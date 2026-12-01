import { CleanWebpackPlugin } from 'clean-webpack-plugin';
import CopyPlugin from 'copy-webpack-plugin';
import { GitRevisionPlugin } from 'git-revision-webpack-plugin';
import HtmlWebpackPlugin  from 'html-webpack-plugin';
import fs from 'fs';
import path from 'path';
import TerserPlugin from 'terser-webpack-plugin';
import webpack from 'webpack';

// Modified for CityCode (Brendan Babb, November 2026): extra towns and cards, kept in folders named `extra`
// that are not in the repository, go into the game only if those folders are there. A build made with
// CITYCODE_EXTRAS=0 in the environment leaves them out even then (see src/towns.js); so does `--env extras=0`, which
// works in any shell. A build made with CITYCODE_SITE_URL set to the address the site will be published at gives the page a
// link preview picture, which has to be named by its full address. The built site is made to sit on a plain static host: every file name in it is lowercase, it holds
// a .nojekyll file for GitHub Pages, and the build no longer needs a branch called main, or git at all. The How to play page (howto.html) is built like the About page.

// Workaround now this is a module...
import { fileURLToPath } from 'url';
import { dirname } from 'path';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// const StripAssertionCode = require('ts-transformer-unassert').default;

const ADD_TS_EXTENSIONS_TO_WEPACK = [".ts", ".tsx", ".js"];
const SUPPORT_FULLY_QUALIFIED_TS_ESM_IMPORTS = {
  ".js": [".js", ".ts"],
  ".cjs": [".cjs", ".cts"],
  ".mjs": [".mjs", ".mts"],
};
const HANDLE_TYPESCRIPT_WITH_TS_LOADER = { test: /\.([cm]?ts|tsx)$/, loader: "ts-loader" };

const OUTPUT_DIRECTORY = 'dist';

function recursivelyCopy(dir) {
  return {from: dir, to: dir, toType: 'dir'};
}

function cleanUpLeftovers() {
  return new CleanWebpackPlugin();
}

// The licence files keep their usual names in the repository. In the built site they get lowercase names, as
// the hosts we publish to tell upper case from lower.
function copyStaticAssets() {
  return new CopyPlugin({
    "patterns": [
      {from: 'css', to: 'css', toType: 'dir', globOptions: {ignore: ['**/FONT_LICENSE.markdown']}},
      recursivelyCopy('images'),
      recursivelyCopy('sprites'),
      {from: 'css/FONT_LICENSE.markdown', to: 'css/font_license.md', toType: 'file'},
      {from: 'LICENSE', to: 'license.txt', toType: 'file'},
      {from: 'COPYING', to: 'copying.txt', toType: 'file'},
      {from: 'MicropolisPublicNameLicense.md', to: 'name_license.md', toType: 'file'},
    ]
  });
}

// GitHub Pages runs a site through Jekyll unless it finds this file
function addNoJekyllFile() {
  return {
    apply(compiler) {
      compiler.hooks.thisCompilation.tap('NoJekyll', compilation => {
        compilation.hooks.processAssets.tap(
          {name: 'NoJekyll', stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL},
          () => compilation.emitAsset('.nojekyll', new webpack.sources.RawSource('')));
      });
    }
  };
}

// The minifier moves licence comments out of the bundle into a file beside it; give that a lowercase name too
function minifyWithLowercaseLicenceFile() {
  return new TerserPlugin({
    extractComments: {
      condition: 'some',
      filename: fileData => `${fileData.filename}.license.txt`,
      banner: licenceFile => `For license information please see ${licenceFile}`,
    },
  });
}

// Sites that show a preview of a link want the full address of its picture, so those tags are only written when
// the build is told where the site will live. Nothing in the game itself uses the address.
function siteUrl() {
  const url = (process.env.CITYCODE_SITE_URL || '').trim();
  if (!/^https?:\/\/[^\s"<>]+$/.test(url)) return '';
  return url.endsWith('/') ? url : url + '/';
}

function injectBundleIntoHTML(gitHash) {
  return new HtmlWebpackPlugin({
    gitHash,
    siteUrl: siteUrl(),
    inject: true,
    hash: true,
    template: './index.html',
    filename: 'index.html'
  });
}

function injectBuildIdIntoAbout(gitHash) {
  return new HtmlWebpackPlugin({
    gitHash,
    inject: false,
    hash: true,
    template: './about.html',
    filename: 'about.html'
  });
}

function injectBuildIdIntoHowTo(gitHash) {
  return new HtmlWebpackPlugin({
    gitHash,
    inject: false,
    hash: true,
    template: './howto.html',
    filename: 'howto.html'
  });
}

function injectBuildIdIntoNameLicense(gitHash) {
  return new HtmlWebpackPlugin({
    gitHash,
    inject: false,
    hash: true,
    template: './name_license.html',
    filename: 'name_license.html'
  });
}

function addDevelopmentConfigTo(options) {
  options.devServer = {
    contentBase: `./${OUTPUT_DIRECTORY}`
  };

  options.devtool = 'source-maps';
  options.mode = 'development';
}

function addProductionConfigTo(options) {
  /*
  const assertionStrippingConfig = {
    options: {
      getCustomTransformers: () => {
        return ({before: [StripAssertionCode]});
      }
    }
  };
  stripTSAssertionsRule = Object.assign(assertionStrippingConfig, HANDLE_TYPESCRIPT_WITH_ATL);
  options.module.rules.push(stripTSAssertionsRule);
  */
}

function getBuildId() {
  // Technically don't need to use the webpack plugin, as not passing it to Webpack...
  const gitPlugin = new GitRevisionPlugin({
    commitHashCommand: `log -1 --pretty=format:%h HEAD`
  });

  // A copy of the source with no git history can still be built
  try {
    return gitPlugin.commithash().slice(0, 12);
  } catch (e) {
    return 'unknown';
  }
}

function commonOptions(env) {
  const buildId = getBuildId();
  const haveExtras = ['towns', 'cards', 'compare'].every(kind => fs.existsSync(path.resolve(__dirname, 'data', kind, 'extra')));
  const withoutExtras = !haveExtras || process.env.CITYCODE_EXTRAS === '0' || String(env.extras) === '0';

  const options = {
    entry: './src/micropolis.js',
    resolve: {
      extensions: ADD_TS_EXTENSIONS_TO_WEPACK,
      extensionAlias: SUPPORT_FULLY_QUALIFIED_TS_ESM_IMPORTS,
    },
    module: {
      rules: [
        HANDLE_TYPESCRIPT_WITH_TS_LOADER,
      ],
    },
    output: {
      path: path.resolve(__dirname, OUTPUT_DIRECTORY),
      filename: 'src/micropolis.js',
      // Every address the bundle works out is relative to the page, so the site runs from any folder
      publicPath: '',
    },
    optimization: {
      minimizer: [minifyWithLowercaseLicenceFile()],
    },
    // The bundle is one file of about half a megabyte, and is meant to be
    performance: {hints: false},
    plugins: [
      new webpack.DefinePlugin({'process.env.CITYCODE_EXTRAS': JSON.stringify(withoutExtras ? '0' : '1')}),
      cleanUpLeftovers(),
      copyStaticAssets(),
      addNoJekyllFile(),
      injectBundleIntoHTML(buildId),
      injectBuildIdIntoAbout(buildId),
      injectBuildIdIntoHowTo(buildId),
      injectBuildIdIntoNameLicense(buildId),
    ],
  };

  return options;
}

export default function(env, argv) {
  let options = commonOptions(env || {});

  if (env && env.development) {
    addDevelopmentConfigTo(options);
  } else {
    addProductionConfigTo(options);
  }

  return options;
};
