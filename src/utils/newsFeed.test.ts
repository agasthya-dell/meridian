import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyTechCategory,
  parseFeedXml,
  sanitizeExternalUrl,
  stripHtmlToText,
} from './newsFeed.ts';

test('sanitizeExternalUrl allows only http and https links', () => {
  assert.equal(sanitizeExternalUrl('https://techcrunch.com/2026/story'), 'https://techcrunch.com/2026/story');
  assert.equal(sanitizeExternalUrl('http://example.com/post'), 'http://example.com/post');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeExternalUrl(''), null);
});

test('stripHtmlToText removes tags and scripts and decodes entities safely', () => {
  const dirty = '<![CDATA[<p>New <b>GPU</b> chip &amp; SDK<script>evil()</script> — 2026&#39;s release.</p>]]>';
  const clean = stripHtmlToText(dirty, 200);
  assert.equal(clean, "New GPU chip & SDK — 2026's release.");
});

test('parseFeedXml parses RSS items and Atom entries cleanly', () => {
  const rss = `
    <rss version="2.0"><channel>
      <item>
        <title>Open-source quantum compiler ships</title>
        <link>https://example.org/quantum</link>
        <description><![CDATA[<p>Faster circuit synthesis for lab hardware.</p>]]></description>
        <pubDate>Tue, 22 Dec 2026 10:00:00 GMT</pubDate>
      </item>
    </channel></rss>`;
  const parsedRss = parseFeedXml(rss, 5);
  assert.equal(parsedRss.length, 1);
  assert.equal(parsedRss[0].link, 'https://example.org/quantum');
  assert.equal(parsedRss[0].description, 'Faster circuit synthesis for lab hardware.');

  const atom = `
    <feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <title>European satellite broadband expands</title>
        <link rel="alternate" href="https://example.eu/sat" />
        <summary>Low-earth orbit constellation adds 40 nodes.</summary>
        <updated>2026-12-22T09:00:00Z</updated>
      </entry>
    </feed>`;
  const parsedAtom = parseFeedXml(atom, 5);
  assert.equal(parsedAtom.length, 1);
  assert.equal(parsedAtom[0].title, 'European satellite broadband expands');
  assert.equal(parsedAtom[0].link, 'https://example.eu/sat');
});

test('classifyTechCategory maps global news headlines accurately', () => {
  assert.equal(classifyTechCategory('Critical zero-day vulnerability patched in OpenSSH'), 'Security');
  assert.equal(classifyTechCategory('New open-weight LLM slashes inference latency'), 'AI & Models');
  assert.equal(classifyTechCategory('Next-gen Nvidia chip hits mass production'), 'Hardware');
  assert.equal(classifyTechCategory('SpaceX launches deep space telescope mission'), 'Science');
  assert.equal(classifyTechCategory('Global telecom merger reshapes fiber networks'), 'World Tech');
});
