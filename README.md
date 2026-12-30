# RC TuneSheet

Web app that creates an Excel file and a Tune Sheet (A4 image) from a model setup on the VBar website.

Paste the table from vstabi.info, edit names and values, choose a picture and color theme, and save. See **Help** in the app for instructions.

Everything happens in the browser. Setups and pictures are not sent anywhere.

## Files

| File | Contents |
|---|---|
| `index.html`, `stil.css` | The page and the user guide |
| `app.js` | Buttons, editable table and saving |
| `oppsett.js` | Parsing the text, reading and writing Excel |
| `innhold.js` | The lines of the Tune Sheet, and which values they use |
| `tunesheet.js`, `temaer.js` | Drawing the Tune Sheet, and the color themes |
| `eksempel.xlsx` | Example data for **Load example**, and the rows of the empty table |
| `sw.js`, `app.webmanifest` | Offline use and installing on the home screen |

The app has no build step and no dependencies. It must be opened from a web server, such as GitHub Pages, not by double-clicking `index.html`.

Inspired by Francisco Meglia's Tune Sheet.