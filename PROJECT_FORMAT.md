# Manga project format

Project files are UTF-8 JSON with pageWidth 600 and pageHeight 850.
Coordinates are pixels from the top left. Export resolution does not alter
these coordinates.

Single pages use version 1. A minimal file looks like this.

~~~json
{"version":1,"pageWidth":600,"pageHeight":850,"panels":[],"bubbles":[]}
~~~

Books use version 2. The active page is zero based. Each page owns its layers.
A copied page may reuse identifiers from another page.

~~~json
{
  "version": 2, "pageWidth": 600, "pageHeight": 850, "active": 1,
  "pages": [
    {"panels": [], "bubbles": []},
    {"panels": [], "bubbles": []}
  ]
}
~~~

- Maximum 50 pages and 250 combined layers per page. Each layer needs a
  nonblank ID unique within its page. Layers draw from back to front in each array.
- Panels are at least 50 × 50 pixels. Artwork scale ranges from 1 to 3.
  The upload control accepts PNG, JPEG and WebP files up to 10 MiB each.
- Speech bubbles are at least 80 × 60 pixels. Text sizes range from 10 to
  48 pixels and borders from 1 to 8 pixels. Resize the bubble if text clips.
- The encoded file must fit within 50 MiB. Base64 artwork increases file size.
  Use smaller images before duplicating many illustrated pages.
- Keep a backup of older files. Invalid geometry, external image links and
  unsupported versions are rejected before the open composition is replaced.

History and selection are temporary. Project files include dialogue and
embedded artwork. Share them only with intended recipients.
