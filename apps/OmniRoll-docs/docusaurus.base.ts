import type * as Preset from '@docusaurus/preset-classic';
import type { Config } from '@docusaurus/types';
import { themes as prismThemes } from 'prism-react-renderer';
// eslint-disable-next-line @nx/enforce-module-boundaries
import packageJson from '../../package.json';

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

export interface ConfigArgs {
  docs: {
    baseUrl: string;
  }
  app: {
    baseUrl: string;
  }
}

function config(args: ConfigArgs): Config {
  return {
    title: 'OmniRoll doc',
    tagline: 'One App. Every Game. Infinite Setups.',
    favicon: 'img/logo.png',

    plugins: [
      'docusaurus-plugin-sass',
    ],

    // Future flags, see https://docusaurus.io/docs/api/docusaurus-config#future
    future: {
      v4: true, // Improve compatibility with the upcoming Docusaurus v4
    },

    // Set the production url of your site here
    url: args.docs.baseUrl,
    // Set the /<baseUrl>/ pathname under which your site is served
    // For GitHub pages deployment, it is often '/<projectName>/'
    baseUrl: '/',

    // GitHub pages deployment config.
    // If you aren't using GitHub pages, you don't need these.
    organizationName: 'loganmzz', // Usually your GitHub org/user name.
    projectName: 'OmniRoll', // Usually your repo name.

    onBrokenLinks: 'throw',

    // Even if you don't use internationalization, you can use this field to set
    // useful metadata like html lang. For example, if your site is Chinese, you
    // may want to replace "en" with "zh-Hans".
    i18n: {
      defaultLocale: 'en',
      locales: ['en'],
    },

    presets: [
      [
        'classic',
        {
          docs: {
            routeBasePath: '/',
            sidebarPath: './sidebars.ts',
            // Please change this to your repo.
            // Remove this to remove the "edit this page" links.
            editUrl:
              'https://github.com/loganmzz/OmniRoll/tree/main/apps/OmniRoll-docs/',
          },
          blog: {
            path: './news',
            routeBasePath: 'news',
            showReadingTime: true,
            feedOptions: {
              type: ['rss', 'atom'],
              xslt: true,
            },
            // Please change this to your repo.
            // Remove this to remove the "edit this page" links.
            editUrl:
              'https://github.com/loganmzz/OmniRoll/tree/main/apps/OmniRoll-docs/',
            // Useful options to enforce blogging best practices
            onInlineTags: 'warn',
            onInlineAuthors: 'warn',
            onUntruncatedBlogPosts: 'warn',
          },
          theme: {
            customCss: [require.resolve('./src/css/custom.scss')],
          },
        } satisfies Preset.Options,
      ],
    ],

    themeConfig: {
      colorMode: {
        respectPrefersColorScheme: true,
      },
      navbar: {
        title: `OmniRoll doc ${packageJson.version}`,
        logo: {
          alt: 'OmniRoll Logo',
          src: 'img/logo.png',
        },
        items: [
          { to: '/news', label: 'News', position: 'left' },
          {
            href: args.app.baseUrl,
            label: 'OmniRoll',
            position: 'right',
          },
          {
            type: 'html',
            value: '<a href="https://github.com/loganmzz/OmniRoll" target="_blank" class="navbar__link menu__link"><i class="pi pi-github" aria-description="GitHub repository"></i></a>',
            position: 'right',
          },
        ],
      },
      footer: {
        style: 'dark',
        links: [
          {
            title: 'Links',
            items: [
              {
                label: 'GitHub',
                href: 'https://github.com/loganmzz/OmniRoll',
              },
            ],
          },
        ],
        copyright: `Copyright © ${new Date().getFullYear()} OmniRoll.`,
      },
      prism: {
        theme: prismThemes.github,
        darkTheme: prismThemes.dracula,
      },
    } satisfies Preset.ThemeConfig,

    customFields: {
      app_url: args.app.baseUrl,
    },
  };
};

export default config;
