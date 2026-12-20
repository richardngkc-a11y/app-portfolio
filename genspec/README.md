# GenSpec · Generator sizing and energy cost

An interactive engineering portfolio project by Richard Ng. Size a diesel generator for a fictional Singapore cold store, then estimate the cost of each kilowatt-hour over the project's life.

[Try the live demo](https://richardngkc-a11y.github.io/app-portfolio/genspec/)

## Try the case

1. Open **Size the generator**. The connected running load starts at 461 kW. With a 15% reserve, the application screens six published 400 V, 50 Hz MTU prime ratings and selects a 600 kW / 750 kVA set. The selected set links to its manufacturer's specification sheet.
2. Transfer the selection to the energy-cost calculator. An average load of 300 kW over 4,200 hours gives 1,260 MWh per year.
3. Change the fuel price or financing assumptions. Compare the fixed-charge-rate and discounted cash-flow estimates and download the analysis as a CSV.

The example uses illustrative operating costs in Singapore dollars. Sizing covers steady-state running loads, power factor, reserve and average duty. Final equipment selection also requires project-specific checks such as motor starting, site derating and transient performance. The 3D viewer shows an illustrative open-frame genset.

## Publish with GitHub Pages

1. Extract the downloaded ZIP. Create a new public GitHub repository, for example `genspec-demo`, using `main` as the default branch.
2. In the new repository, choose **uploading an existing file** on the Quick setup page, or **Add file → Upload files** if the repository already contains a file. Select the extracted files, including `index.html`, and commit them to `main`. Place the files at the top level so that the repository's **Code** tab shows `index.html` immediately.
3. Open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then select **main**, **/(root)** and **Save**.
4. When the deployment finishes, select **Visit site** in **Settings → Pages**. Copy that address for your CV. Open it on your phone and try **Size the generator → Calculate energy cost**.

If an upload dialog hides `.nojekyll`, you can add an empty file with that exact name using **Add file → Create new file**. The app runs entirely in the browser and requires no build command, API key or server configuration.

[GitHub guide to uploading files](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository) · [GitHub Pages publishing settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Source files

| Files | Purpose |
| --- | --- |
| `index.html`, `demo.css`, `demo.js` | Landing page, load schedule, set selection and navigation |
| `genset-geometry.js`, `genset-viewer.js` | 3D assembly, rotation controls and rendering |
| `lcoe-engine.js` | Fixed-charge-rate and discounted cash-flow calculations |
| `lcoe-ui.js`, `lcoe.css` | Editable assumptions, results, sensitivity analysis and CSV export |
| `.nojekyll` | Serves the repository as static files on GitHub Pages |

For a local preview, extract all files into the same folder and open `index.html` in a modern browser.
