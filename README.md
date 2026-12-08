# NewCo Studio

Marketing site for https://studio.newcopacks.co.uk/.

The home page and the privacy notice are indexable. The thank-you page, the 404 page and everything under /demos/ stay noindex.

## IndexNow

`d11cd328db82b8a17f1e6f13d7852d41.txt` at the site root contains the IndexNow key. `scripts/indexnow_ping.py` reads `sitemap.xml` and POSTs those URLs to `https://api.indexnow.org/indexnow`, with the key and `https://studio.newcopacks.co.uk/d11cd328db82b8a17f1e6f13d7852d41.txt` as the key location.

The script uses the Python standard library only. It is not part of the GitHub Pages build (the `scripts` folder is excluded in `_config.yml`) and it is not run in CI. Run it by hand after a deploy, once the key file is on the live site:

```
python3 scripts/indexnow_ping.py
```

`python3 scripts/indexnow_ping.py --dry-run` prints the JSON and does not send it. Two older key files, `fa8fe157edbc0fa83a766a24108fb0d0.txt` and `72c3d7f648c647666340f150d7082e64.txt`, stay in the repo. `BingSiteAuth.xml` is the Bing verification file and stays as it is.
