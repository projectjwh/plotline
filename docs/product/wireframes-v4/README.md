# Plotline wireframes v4

Open **index.html** in a local checkout with the **assets** folder beside it. No server, sign-in or live API is needed. GitHub shows the HTML source in its file viewer.

[Linked PDF](Plotline-04.pdf) · [Reference inventory and measurements](Plotline-04-Inventory.xlsx) · [Analysis](Analysis.png) · [History](History.png) · [MY](MY.png)

![Home with six title snapshots, reader activity, calendar and recent titles](Home.png)

## Review paths

- Start on Home. Scroll through three ranking columns, fan discussions and trends. Select Night Courier to compare episodes, reader trends and title analysis.
- Under Analysis, switch from Overview to History for the paired readership, episode and monthly panels. News & notices separates editorial coverage from publisher announcements.
- Open MY, Following and Settings to inspect saved groups. Saved and Calendar on the right open the drawer examples.
- Open Research and select the first report to review its embedded and full-page layouts.
- Use Actual size for the 2,048 px desktop canvas. Show links reveals the active areas. The screen picker includes the individual states. Menu settings supports hiding and reordering tabs, with local storage when available.

This is a click-through design study. All examples are fictional. Screen images have interactive links. Forms, charts and post content illustrate states. Account changes, publishing, tracking and analytics services are outside this prototype. The 59 desktop and 71 phone states include menu configuration on both devices. Phone layouts adapt the desktop references.

## Rebuild and test

Run these commands from this directory with Python 3.11+ and Node.js 20+ in a development environment.

```sh
python -m pip install pymupdf==1.26.6
python build.py
node test.cjs
python package_viewer.py
node test.cjs --packaged
```

The linked PDF supplies the screen geometry and link destinations. Keep its page order synchronized with **screens.json**. Edit **viewer.html.in** for navigation, styling and configuration. The first build produces a standalone **Plotline-04.html** for sharing. The second splits the same screens by device and section for the checked-in viewer. Run **node test.cjs --packaged** alone to check a fresh checkout.

Tests check image dimensions, link destinations, the device switch, display sizing and menu configuration with a simulated DOM. Visual comparison with the reference captures is separate. The inventory records observed layouts and design choices. Color intensities are visual estimates.

![Title detail and fixed side columns](Analysis.png)
