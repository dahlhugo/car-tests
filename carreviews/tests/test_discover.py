import gzip

from carreviews.discover import parse_sitemap, url_matches

INDEX = b"""<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>https://x.se/sitemap-2024.xml</loc><lastmod>2024-12-01</lastmod></sitemap>
</sitemapindex>"""

URLSET = b"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://x.se/test/volvo-ex30</loc><lastmod>2024-05-01</lastmod></url>
  <url><loc>https://x.se/nyheter/polestar-4</loc></url>
</urlset>"""


def test_url_matches():
    assert url_matches("https://www.autocar.co.uk/car-review/volvo/ex30", "Volvo EX30")
    assert url_matches("https://x.se/test-ex-30-twin-motor", "Volvo EX30")
    assert url_matches("https://x.de/vw-id.3-test", "Volkswagen ID.3")
    assert not url_matches("https://x.se/test-volvo-ex90", "Volvo EX30")
    assert not url_matches("https://ex30.example.com/news", "Volvo EX30")


def test_parse_sitemap_index_and_urlset():
    assert parse_sitemap(INDEX) == ([("https://x.se/sitemap-2024.xml", "2024-12-01")], [])
    children, pages = parse_sitemap(gzip.compress(URLSET))
    assert children == []
    assert pages == [("https://x.se/test/volvo-ex30", "2024-05-01"),
                     ("https://x.se/nyheter/polestar-4", "")]
