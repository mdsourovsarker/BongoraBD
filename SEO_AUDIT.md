# BongoraBD SEO Audit

## Existing SEO Status

The repository contains substantial local SEO and structured-data capability:

- public server-rendered HTML pages;
- title, description and canonical handling;
- local robots endpoint;
- sitemap-related implementation;
- public article/journal pages;
- product, category and discovery metadata;
- structured-data generation;
- image alt metadata;
- WebP/image derivative support;
- local technical SEO audit worker;
- catalog and product feed outputs;
- English, Bengali and additional UI locale support.

The application has not been verified against the live domain or Google tools.
Search rankings and Core Web Vitals cannot be certified.

## Rendering and Crawlability

Public pages are static HTML returned by a Python HTTP handler. This is more
crawlable than a client-only React SPA, but it is not framework-level SSR or
prerendering. Dynamic catalog metadata must be verified against the final public
route output.

The repository has a product detail route and `/p/` discovery handling. Final
canonical URL behavior must be tested on the live domain.

## Metadata

Verified source capabilities include title, meta description and canonical
tags. Unique metadata is not guaranteed for every dynamic route and must be
tested from actual rendered pages.

## Robots and Sitemap

`/robots.txt` is implemented in the server. Sitemap support exists in source,
but no standalone root `sitemap.xml` or `robots.txt` file was found in the
repository. The live endpoint must be tested and sitemap URLs must use the
approved public origin.

## Structured Data

The local SEO module validates JSON-LD and reports missing/multiple titles,
canonical tags and descriptions. Product data is designed to avoid fake ratings
and invented availability. Actual live structured-data parity remains to be
verified.

## URL and Duplicate Content

The app uses HTML routes such as `/product.html`, `/category.html`,
`/store.html`, and discovery routes under `/p/`. Parameterized catalog filters
require canonical/noindex decisions. Clean descriptive routes will be desirable
for migration but must preserve existing links or add 301 redirects.

## Image SEO

The repository supports local alt text and image derivatives. Every image
should be checked for meaningful alt text, dimensions, format and lazy-loading
behavior. Public files need an R2 delivery/CDN strategy.

## Internal Linking and Content

Public articles, category and product editorial links exist. Link lifecycle,
approval and history are implemented locally. Broken or stale product links
must be checked after catalog changes.

## 404, Pagination and Facets

A custom 404 page exists. Pagination and catalog facets exist, but canonical,
robots and parameter handling should be treated as migration acceptance criteria.
No live crawl was performed.

## Performance

The frontend uses local fonts and static assets. Public cache is implemented
for limited server content. No live CDN or edge cache is present. Field Core
Web Vitals were not tested. Local browser/lab observations remain the only
documented performance evidence.

## Local SEO Problems

1. Live sitemap/robots endpoints are not verified.
2. Public route canonical behavior depends on final deployment origin.
3. Dynamic schema output needs page-by-page validation.
4. Local audit is intentionally bounded and not a Google crawl.
5. Search Console, GA4, Merchant Center API and ranking tools are disconnected.
6. User-authored content is not automatically translated and must not be claimed
   as fully localized.
7. Duplicate and thin pages need live crawl verification.
8. External field CWV and INP data are not available.

## SEO Migration Plan

1. Export all existing public URL and canonical mappings.
2. Preserve current URLs or create tested 301 redirect rules.
3. Verify robots and sitemap responses on staging and production.
4. Render every public template server-side or through verified prerendering.
5. Preserve Organization, WebSite, Breadcrumb and valid Product structured data.
6. Verify canonical and noindex handling for facets and pagination.
7. Move images to R2/CDN with stable paths or controlled redirects.
8. Submit sitemap and Search Console properties after explicit production approval.
9. Configure GA4/analytics only with required consent and owner approval.
