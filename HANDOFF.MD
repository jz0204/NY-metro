# Publishing

GitHub Pages serves `main/docs`. After `npm run package`, copy `downloads/MetroSim-NYC.html` to `docs/index.html` and compare the two files. The regular Vite site expects assets at the domain root and cannot run unchanged under `/NY-metro/`.

Keep the Vercel deployment for streamed assets and trailers. Test the Pages link independently since some networks present a proxy certificate for Vercel.
