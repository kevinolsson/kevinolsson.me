import type { StorybookConfig } from "@storybook/react-vite";
import type { PluginOption } from "vite";

/** Vite plugin options can be nested arrays and promises; flatten them into a plain list. */
const resolvePlugins = async (
  plugins: PluginOption[]
): Promise<PluginOption[]> =>
  (
    await Promise.all(
      plugins.map(async plugin => {
        const resolved = await plugin;
        return Array.isArray(resolved) ? resolvePlugins(resolved) : [resolved];
      })
    )
  ).flat();

const config: StorybookConfig = {
  stories: ["../src/**/*.stories.@(js|jsx|ts|tsx)"],
  addons: ["@storybook/addon-docs"],
  framework: {
    name: "@storybook/react-vite",
    options: {}
  },
  staticDirs: ["../public"],
  async viteFinal(config) {
    // Blog posts are .mdx too. Let the site's own MDX plugin (vite.config.ts) compile them,
    // so they render exactly like on the site, instead of Storybook's docs MDX plugin.
    const plugins = await resolvePlugins(config.plugins ?? []);
    config.plugins = plugins.filter(
      plugin =>
        !(plugin && "name" in plugin && plugin.name === "storybook:mdx-plugin")
    );
    return config;
  }
};

export default config;
