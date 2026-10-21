import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import * as yaml from 'js-yaml';

class Location {
  constructor(readonly path: string) {
  }

  static root(): Location {
    return new Location('/');
  }

  child(...pathes: (string|number)[]): Location {
    return new Location([this.path, ...pathes].join('/'));
  }

  toString(): string {
    return this.path;
  }
}

class FilePath {
  dir: string;
  basename: string;
  fullpath: string;

  constructor(p: string) {
    this.fullpath = path.resolve(p);
    this.dir = path.dirname(this.fullpath);
    this.basename = path.basename(this.fullpath);
  }

  relative(p: string): FilePath {
    const newpath = path.resolve(this.dir, p);
    return new FilePath(newpath);
  }
}

class ReferentialModel {
  private games: Record<string, GameModel> = {};

  getGame(key: string): GameModel {
    let game = this.games[key];
    if (game === undefined) {
      game = new GameModel();
      this.games[key] = game;
    }
    return game;
  }

  toJSON() {
    return Object.fromEntries(
      Object.entries(this.games).map(([key, game]) => [key, game.toJSON()])
    );
  }
}
class GameModel {
  private components: Record<string, ComponentModel> = {};

  getComponent(kind: string): ComponentModel {
    let component = this.components[kind];
    if (component === undefined) {
      component = new ComponentModel();
      this.components[kind] = component;
    }
    return component;
  }

  toJSON() {
    return Object.fromEntries(
      Object.entries(this.components).map(([key, component]) => [key, component.toJSON()])
    );
  }
}
class ComponentModel {
  features = new Set<string>();
  properties: Record<string, PropertyModel> = {};
  set = false;

  getProperty(key: string): PropertyModel {
    let prop = this.properties[key];
    if (prop === undefined) {
      prop = new PropertyModel();
      this.properties[key] = prop;
    }
    return prop;
  }

  update(features: Set<string>, components: unknown[]) {
    if (components.length > 0) {
      this.features = this.features.union(features);
    }
    for (const component of components) {
      const mandatories = new Map(
        Object
          .entries(this.properties)
          .filter(([_key, prop]) => !prop.optional)
      );
      this.set = true;
      if (typeof component !== 'object' || component === null) {
        continue;
      }
      if ('features' in component) {
        const features = component['features'];
        if (Array.isArray(features)) {
          for (const feature of features) {
            if (typeof feature === 'string') {
              this.features.add(feature);
            }
          }
        }
      }
      if ('properties' in component) {
        const properties = component['properties'];
        if (typeof properties === 'object' && properties !== null) {
          for (const [key, value] of Object.entries(properties)) {
            mandatories.delete(key);
            this.getProperty(key).update(value);
          }
        }
      }
      for (const prop of mandatories.values()) {
        prop.optional = true;
      }
    }
  }

  toJSON() {
    return {
      features: this.features.size > 0 ? [...this.features] : undefined,
      ...Object.fromEntries(
        Object
          .entries(this.properties)
          .map(([key, prop]) => [prop.optional ? `${key}?` : key, prop.toJSON()])
      ),
    };
  }
}
class PropertyModel {
  types = new Set<string>();
  optional = false;

  update(value: unknown) {
    let type: string = typeof value;
    if (Array.isArray(value)) {
      const items = new Set(value.map(item => typeof item));
      if (items.size === 0) {
        return;
      } else if (items.size === 1) {
        type = `${[...items][0]}[]`;
      } else {
        type = `(${[...items].join('|')})[]`;
      }
    }
    this.types.add(type);
  }

  toJSON() {
    return [...this.types].join('|');
  }
}

class ReferentialProcessor {
  path: FilePath;
  model = new ReferentialModel();

  constructor({path}: {path: FilePath}) {
    this.path = path;
  }

  async process() {
    const fileContent = await readFile(this.path.fullpath, 'utf-8');
    const data = yaml.load(fileContent);

    if (typeof data !== 'object' || data === null) {
      throw new Error('Referential data must be an object');
    }
    if (!('games' in data)) {
      throw new Error('Referential data must contain a "games" key');
    }
    const games = data['games'];
    if (!Array.isArray(games)) {
      throw new Error('Referential "games" key must be an array');
    }

    const refLoc = Location.root();
    for (const [index, game] of games.entries()) {
      const gameLoc = refLoc.child('games', index);
      if (typeof game !== 'object' || game === null) {
        throw new Error(`${gameLoc}: Game must be an object`);
      }
      if ('include' in game) {
        const include = game['include'];
        if (typeof include !== 'string') {
          throw new Error(`${gameLoc}: "include" key must be a string`);
        }
        const includePath = this.path.relative(include);
        await this.processGameFile({ path: includePath, location: gameLoc });
      } else {
        await this.processGame({path: this.path, game, location: gameLoc});
      }
    }
  }

  async processGameFile({ path, location }: { path: FilePath, location: Location }) {
    const fileContent = await readFile(path.fullpath, 'utf-8');
    const game = yaml.load(fileContent);
    await this.processGame({ path, game, location });
  }
  async processGame({ path, game, location }: { path: FilePath, game: unknown, location: Location }) {
    if (typeof game !== 'object' || game === null) {
      throw new Error(`${location}: Game must be an object`);
    }
    if (!('key' in game)) {
      throw new Error(`${location}: Game must have a "key"`);
    }
    const key = game['key'];
    if (typeof key !== 'string') {
      throw new Error(`${location}: Game "key" must be a string`);
    }
    await new GameProcessor({ path, location, model: this.model.getGame(key), content: game }).process();
  }
}
class GameProcessor {
  path: FilePath;
  location: Location;
  model: GameModel;
  content: Record<string, unknown>;

  constructor({
    path,
    location,
    model,
    content
  }: {
    path: FilePath,
    location: Location,
    model: GameModel,
    content: Record<string, unknown>,
  }) {
    this.path = path;
    this.location = location;
    this.model = model;
    this.content = content;
  }

  async process() {
    await new SetProcessor({
      path: this.path,
      location: this.location,
      model: this.model,
      features: new Set(),
      container: this.content,
    }).process();
  }
}
class SetProcessor {
  path: FilePath;
  location: Location;
  model: GameModel;
  features: Set<string>;
  container: Record<string, unknown>;

  constructor({
    path,
    location,
    model,
    features,
    container,
  }: {
    path: FilePath,
    location: Location,
    model: GameModel,
    features: Set<string>,
    container: Record<string, unknown>,
  }) {
    this.path = path;
    this.location = location;
    this.model = model;
    this.features = features;
    this.container = container;
  }

  async process() {
    let features = this.features;
    if ('features' in this.container) {
      if (!Array.isArray(this.container['features'])) {
        throw new Error(`${this.location.child('features')}: Features must be an array`);
      }
      if (this.container['features'].some(f => typeof f !== 'string')) {
        throw new Error(`${this.location.child('features')}: All features must be strings`);
      }
      features = this.features.union(new Set(this.container['features']));
    }
    if ('components' in this.container) {
      if (typeof this.container['components'] !== 'object' || this.container['components'] === null) {
        throw new Error(`${this.location.child('components')}: Components must be an object`);
      }
      for (const [kind, components] of Object.entries(this.container['components'])) {
        const kindLoc = this.location.child('components', kind);
        if (components === null) {
          this.model.getComponent(kind);
          continue;
        }
        if (!Array.isArray(components)) {
          throw new Error(`${kindLoc}: Components must be an array`);
        }
        this.model.getComponent(kind).update(features, components);
      }
    }
    if ('sets' in this.container) {
      if (!Array.isArray(this.container['sets'])) {
        throw new Error(`${this.location.child('sets')}: Sets must be an array`);
      }
      for (const [setIndex, set] of this.container['sets'].entries()) {
        const setLoc = this.location.child('sets', setIndex);
        if (typeof set !== 'object' || set === null) {
          throw new Error(`${setLoc}: Set must be an object`);
        }
        if ('include' in set) {
          const include = set['include'];
          if (typeof include !== 'string') {
            throw new Error(`${setLoc.child('include')}: Include must be a string`);
          }
          const includePath = this.path.relative(include);
          await this.processSubsetFile({
            path: includePath,
            location: setLoc,
            features,
          });
        } else {
          await this.processSubset({
            path: this.path,
            location: setLoc,
            features,
            set,
          });
        }
      }
    }
  }

  async processSubsetFile({ path, location, features }: { path: FilePath, location: Location, features: Set<string> }) {
    const fileContent = await readFile(path.fullpath, 'utf-8');
    const set = yaml.load(fileContent);
    await this.processSubset({ path, location, features, set });
  }
  async processSubset({ path, location, features, set }: { path: FilePath, location: Location, features: Set<string>, set: unknown }) {
    if (typeof set !== 'object' || set === null) {
      throw new Error(`${location}: Set must be an object`);
    }
    await new SetProcessor({
      path,
      location: this.location,
      model: this.model,
      features,
      container: set as Record<string, unknown>,
    }).process();
  }
}

async function main() {
  const path = new FilePath('apps/OmniRoll/public/data/games/index.yaml');
  const processor = new ReferentialProcessor({ path });
  await processor.process();
  console.log(yaml.dump(processor.model.toJSON()));
}

main()
  .then(() => {
    console.error('\nSUCCESS');
  })
  .catch(e => {
    console.error(`ERROR: ${e}`);
    console.error(e);
    throw e;
  });
