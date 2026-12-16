# Community Map: Quick Guide

## The Pages

- **index.html** is the website: the front page visitors see first, with the map behind its Explore buttons. With no website published yet, it opens the map instead.
- **map.html** is the map itself. Old links and QR codes that point at index.html with a place, tour or event still open the map.
- **edit.html** is the editor. Everything about the map is changed here.
- **tools.html** has QR signs, icons, marker shapes and the Building Designer.

## Making Changes

1. Open `edit.html`.
2. Make your changes. They're kept in this browser right away ("Saved on This Device"), so closing the tab loses nothing.
3. Press **Preview** to see the real map with your changes. Nobody else sees them yet.
4. Press **Publish**. It checks the data first and refuses anything that would break the map. Then it shows what will change, in plain words, and sends it.

### Getting Back Earlier Work

Unpublished changes live only in this browser, so the editor also keeps copies:

- It saves a copy of your work every few minutes, when you leave the tab, and just before anything that throws work away (Discard, Start Over, recovering) or publishes. The last 25 are kept.
- **Help → Recover Earlier Work…** (or the button in Publish) lists them. **Bring This Back** restores one; your current work is copied first, so that can be undone too.
- **Save My Drafts to a File** puts all unpublished work, photos included, in one file. Use it before clearing the browser, or to move work to another computer with **Load Drafts From a File**.
- If this browser can't keep things (private windows, full storage), a yellow warning says so at the top. Publish or save a drafts file before closing.

## Publishing

- **GitHub:** fill in Owner, Repository, Branch and an Access Token once. Every publish is one step, and **Restore** can undo the last one.
  - To make a token: on GitHub go to Settings, Developer Settings, Fine-Grained Tokens. Give it this repository, with **Contents: Read and Write**.
  - The token stays on the computer you typed it on.
- **What you see while publishing:** four steps: **Check**, **Send the changes**, **GitHub builds the site**, **Live**. GitHub takes a minute or two to build. The editor watches the live site and says **Live now** when visitors can see the change, with links to open the website and the map. You can close the window meanwhile. If it fails, it says nothing on the live site changed and your work is still here.
- **Things worth a look** never stop Publish. Some are about **making it easier for everyone to use**: photos without captions (a screen reader says nothing for them), audio or video without a transcript, stories with no text, blocks with no heading, buttons that say "Click here" or nothing, colors that are hard to read, and categories that look the same except for color.
- **Download as ZIP:** works with any web host. Upload the files through the host's file manager or FTP, keeping the folders. Turn on **The Whole Site** for a brand-new host.

## The Folders

| Folder | What's in it |
| --- | --- |
| `data/` | The 11 data files: settings, items, categories, tags, media, tours, passport, happenings, map layers, icons and the website. The editor writes these. |
| `media/` | Photos (with small copies in `media/thumbs/`), audio and animations. |
| `overlays/` | Old maps. |
| `events/` | Event and interior folders. Each one only holds the files that differ from the main map. |
| `app/` | The code. Nobody needs to open it, and the editor never changes it. |
| `samples/` | A made-up sample town for learning. Not needed on a live site. |

## Search Tags

- A place has one **category** but can have many **tags** (Furniture, Tools, Underground Railroad…).
- In the editor, open an item and press **Add Tags**. Check tags from the list, or type a **New Tag** and pick its group.
- Gray tags are ready-made suggestions (Yard Sale, History, Events, Good to Know). One joins this map's own list the first time it's used. **Suggest From** picks which sets show.
- Rename, regroup or delete a tag in the Items panel, under **Tags**. A rename changes it everywhere.
- Bringing in a spreadsheet: a column called Tags (or "What are you selling?") is read too. Commas or semicolons go between tags; new ones are added to the list.

### Bringing In a Spreadsheet, and Many Photos at Once

**Items → Bring In From a Spreadsheet:** paste rows from Excel or Google Sheets (with the heading row), or pick a CSV file. Each row becomes a place. It guesses which column is which, and you can change any of its guesses. Besides name, category, description, address, tags and the rest, it reads:

- **Inside (Group, Booth, Row…):** the booth, stall, row, aisle, shelf or room it's in. A name that matches an existing group puts it in that group. A new name makes a new group, with no spot yet: place each new group on the map once, and everything inside is found through it.
- **Floor:** a floor's name ("Upstairs"), its id, or its number (1 = the first floor).
- **Short Preview:** a column called Price, Summary or Short lands here. "$18" shows under the name in search results and lists.
- **Photo File Name:** the photo for that row ("blue-vase.jpg"). When rows name photos, it offers to add them right after.

**Items → Add Many Photos at Once:** pick or drop a batch of photos. Each one goes to the place whose name matches its file name:

- **turbo-lane.jpg**, **Turbo_Lane.png** and **TURBO LANE.webp** all go to Turbo Lane.
- **turbo-lane-2.jpg** becomes its second photo.
- Other Names and IDs match too, and so do the file names from the spreadsheet's Photo column.

You check the matches, fix any by hand or skip a photo, then add them. One Undo takes the whole batch back.

### Indoors: Rows, Booths, Stalls and Shelves

For an arcade, a flea market, a shop or anything with stalls, each row, booth or shelf is a group with one spot on the plan. The things in it (games, a vendor's items, products) are inside it.

- They **don't need a spot of their own.** Visitors tap the booth and get its list.
- **Search, a website card or a QR code** for one of them goes to its booth and opens it, switching floors if needed.
- **Give a spot only to what needs one,** like a big machine or a fixed display. Moving something to another booth is a one-field change.
- Visitors filter with the **Tags** button, find tags in search, and tap a tag on a card to see everything with it. `?tag=furniture` links straight to those places.
- Look panel: tap the Tags tile to choose **any** checked tag (more results) or **every** checked tag (fewer).

## When Something Looks Wrong

- Add `?debug=1` to the map's address to see a list of problems, naming the file and the item.
- Add `?safe=1` to load the map with the extras switched off.
- Other handy links:
  - `?intro=1` replays the welcome screen.
  - `?pretend=1` gives a dot you can drag to test Near Me.
  - `?resetpassport` clears a phone's passport.
  - `?camdebug=1` outlines a tour's camera frame.

## Using a Keyboard

Everything works without a mouse, in the editor, the website and the map:

- **Tab** moves forward and **Shift+Tab** back. The control with the keyboard has a ring around it.
- **Enter** or **Space** presses a button. In the item list, it opens the item and moves you to its first field. **Escape** closes it and returns you to the list.
- **Escape** closes any window or small menu, and the keyboard goes back to where you were. While a window is open, Tab stays inside it.
- Small menus (like a block's ⋯) open with the first choice ready. **Up** and **Down** arrows move between choices.
- On the map, every marker is a button. **Tab** or **Escape** skips the welcome screen and goes to search.

## Updating the Program

When there's a new version, don't upload it by hand. In the editor, press **Publish**, then **Update the Program…**, and pick the update ZIP. Only program files go to GitHub; your places, photos, happenings, website and settings are never sent, even if the ZIP has a data folder in it. Files that haven't changed are skipped. It's one publish, so **Restore → Undo This Publish** takes it back. In about a minute, reload the editor with Ctrl+Shift+R.

To check which version is running, open **Help**: the top of it says "Program version" and a date. The Update the Program window shows it too. If the date hasn't changed after an update, GitHub Pages hasn't finished, or the browser kept the old copy: wait a minute, then reload with Ctrl+Shift+R (Cmd+Shift+R on a Mac).

Why a marker isn't showing: an item's settings say so at the top (no map spot, a category that starts off, a story or photo spot waiting for zoom, or inside a group).

## The Website

`index.html` is the website: a front page for visitors, made for any town, county or group. It doesn't need a map to start. Begin in the editor's **Website** panel (or the first-time setup, which asks **A Map, A Website or Both** first). Make two choices:

1. **What it's for.** This decides the starting blocks, the menu words and a suggested style and layout:
   - **Destination:** tourism for a parish, county or region.
   - **Heritage:** historical societies, museums, cemeteries.
   - **Community:** towns and community groups.
   - **Outdoors:** parks, trails and recreation.
   - **Event:** festivals, fairs and seasonal events.
   - **Shop or Venue:** arcades, flea markets, shops and anything with booths or stalls. It starts with a search over everything inside, the floor map, hours and news.
2. **A style.**

Everything can be changed afterwards.

### Your Own Map Instead of Streets

Any site can use its own picture as the whole map instead of streets: a floor plan, a drawing, a park, campus or festival map, a cemetery plat. There are two ways:

- **In the first-time setup:** on **Where Is It?**, under **Or Use Your Own Map**, pick **Upload a Picture** or **Create Your Own**. Create Your Own opens the Building Designer, where you draw walls, rooms, booths, aisles and labels; **Use This Map** puts the drawing straight on the map. Once your own map is in place, the setup skips the street-only steps (the outline and the visitor area). A Shop or Venue site sees this choice first.
- **Later:** in the **Map** panel, under **Your Own Map Instead of Streets**.

**Use This Map** sends only what you drew: the grid and the selection handles are left out, and the empty sheet around the drawing is trimmed off (with the same trim on every floor, so floors still line up). For any picture with a plain border, the map, the editor and the website's Map block open on the drawn part, not on the empty margin, so a small building on a big sheet fills the frame. The website's Map block preview also shows a plan you haven't published yet.

Add upstairs floors in the same place; each floor gets a button on the map, and each place's **Floor** puts it on one. A drawing sent again from the Building Designer under the same floor name replaces that floor's picture instead of adding a copy. **Go Back to Streets…** undoes it. From Tools → Building Designer, **Send to Indoor Plan** now offers this map as well as any inside maps.

When there are many things close together, like a row of arcade machines:

- **Marker Size: Shrink to Fit** (Look → More Options, or the Map panel under Your Own Map). The default, **Always Full Size**, is right for most maps. With Shrink to Fit, each marker is about as big as the space to its nearest neighbor: from far out, a crowded row is a line of small colored dots, and as visitors zoom in each dot grows back into a full marker. Groups and the open place stay full size. A category can stay full size too (Items → the category → **Keep Full Size**), for things people look for across the room: Restrooms, Exits, the Prize Counter. A Shop or Venue that starts on its own floor plan gets Shrink to Fit to begin with.
- **Put each pin where people stand**, on the front edge of the machine, not its middle. Two rows of cabinets back to back then have their pins two cabinet depths apart instead of one.
- **Place a Row** (Items panel, or a group's **Place Its Members in a Row…**). Tap the first machine, then the last, choose how many, and pick what fills the row: a group's places that have no spot yet, any places without a spot, or new places (Machine 1, Machine 2…). They go in evenly spaced, in list order (the spreadsheet's order), starting where you tapped first; **Flip the Order** swaps the ends. One Undo takes the whole row back. A wall of 15 machines plus 30 back to back is three rows: three pairs of taps.
- **A tap on a crowd asks which one.** When a tap lands on several markers at once, the card lists them to choose from, instead of guessing.
- **Group them** by row or area, for example "Pinball Alley · 12 games". Set each machine to **Inside a Group (Hidden Until Opened)**. The whole-floor view then shows a few tidy markers. Tapping one shows its machines at their exact spots, plus a list.
- **Search lights things up.** While visitors type in the map's search, every match glows and the rest fade. **Show All on the Map** (or Enter) lists the matches in the card and fits the map to them. A category's name in the search lights up that whole category. The place whose card is open gets a ring. On the website, the Search block's **See All on the Map** opens the map the same way.
- **Search jumps in close.** On a floor plan, going to a place (from search, a website card or a QR code) zooms in until the nearest neighbor is about a thumb's width away. You see the machine, with one or two beside it.

**Long, wide pictures** (arcade marquees, panoramas) are shown whole, with nothing cropped off the ends, on the map's cards and on the website's cards and search results. This happens on its own, whenever a picture is more than twice as wide as it is tall.

### Looks: Style, Layout and the Parts

Each look is built from separate parts, and **Look and Colors** changes any of them:

- **Style** sets four parts at once, as a starting point. There are 15 styles, and the ones made for your kind of site come first (More Styles has the rest). Each card shows a small preview in its own colors and lettering.
- **Layout** arranges the blocks: Classic, Map First, Magazine or Bento. Any style works with any layout.
- **Fine-Tune the Look** changes one part at a time:
  - **Color Scheme:** 15 schemes, plus Match the Map. **Use the Main Color on the Map Too** copies the website's main color to the map.
  - **Lettering:** six font pairs. Classic, Old Print, Clean Modern, Sturdy Slab, Bold Poster (headings in capitals) and Friendly.
  - **Header:**
    - **Photo Banner:** the photo across the top, words on the left.
    - **Full Photo:** one big photo filling the screen, with large words and the buttons in the middle.
    - **Photo Beside:** the words on the left, the photo on the right.
    - **Color Band:** the main color with the words; no photo.
  - **Corners:** Round, Soft or Square.
  - **Your Own Colors:** any main, accent, page and box color.

The header's buttons:

- The second button goes to Exhibits when there are some. Otherwise it goes to Plan Your Visit, the Schedule, Trail Conditions or Events, whichever comes first. You can pick another block, and other words, in the header's ⚙.
- The header can also show a **Countdown** to an event's dates: "Starts in 12 days", then "Today" or "On now". It disappears once the event is over.

If the menu is too long for the bar, it folds into the ☰ button, the same as on a phone.

The Website panel has four parts: **Your Place** (the name, shared with the map, the address, phone and email, and the icon), **Look and Colors** (the layout, colors and banner photo), **Blocks** (the page, top to bottom) and **Back Up or Load**. Everything else about a block, like the hours, the contact details or which places to show, is in that block's own settings (⚙).

- **Your Place:** the place's name and outline. Search for it, and its outline becomes the site's icon in the header and on the browser tab, unless you add a logo. Anywhere the wording says `{place}`, the name goes in.
- **The header** has a small label, the headline, a line under it, and an optional **Blurb**: a few sentences about the place over the header photo or map. Click any of them on the preview to type.
- **Blocks:** the page is a stack of blocks. The Add menu groups them: **From your map** (they update themselves: Map + Random Places, What's On, Events, Schedule by Day, Stories, Communities, Plan Your Visit, Photo Spots, Tours and Trails, Trail Conditions, Hours), **Your own words and pictures** (Welcome Header, Text and Photo, Boxes with Buttons, Announcements, Timeline, Big Photo, Contact) and **Inside maps: museums and buildings** (Hand-Picked Places and Exhibit Cards, for a map with an inside view, made in Items → a place → Inside This Place). Each block's **What Is This Block?** (in its ⋯ menu, and at the top of its settings) says what it shows, where its content comes from, and where to change it. An older **Support** block turns into Boxes with Buttons by itself.
- **Arrange it on the page:** while the Website panel is open, the preview is the real page. Each block has a small bar: drag it by its **name**, **⚙** opens everything about it, and **⋯** moves it up or down, sets its width, hides it, explains it, or deletes it. **+ Add a Block Here** goes between blocks. Click any words to type over them, and use **Change Photo** on any picture. **Arranging: Off** shows the page as visitors see it. On a computer the preview is drawn at desktop width and shrunk to fit, so it matches what visitors see.
- **Layouts change only the look.** Switching layouts never moves, adds or hides blocks. **Use This Layout's Suggested Order** (in Look and Colors) puts them in the layout's usual order if you want it; Map First also offers to move the map to the top.
- **Block Options** (closed at the bottom of every block's settings): its background, whether and how it's in the menu, and (Bento and Magazine) its width.
- **Widths (Bento and Magazine):** each block can be ¼, ½, ¾ or full width, from its ⋯ menu, Block Options, or by dragging the handle on its right edge. Blocks sit side by side when they fit, in page order: for example, Plan Your Visit at ¼ placed just before a ¾ map sits to the map's left. Phones always show one block per row.
- **The menu** is built from the blocks, in page order. In a block's **Block Options**, **Show in Menu As** changes its menu words or gives a block like Text and Photo a menu link ("Getting Here"), and **Show in the Menu** leaves it out.
- **Boxes with Buttons:** a heading, then up to 8 boxes (4 to a row), each with a title, text, an optional photo and its own button. Good for How Can I Help, or links out to other projects like a cemetery survey. **Text and Photo** can have up to 4 buttons too. Links to other sites (including your other GitHub projects) open in a new tab.
- **Colors:** Look and Colors sets the main and accent colors, the **Page Background** and the **Box and Card Color**; **Match the Map** uses the map's Theme Color. Any block can have its own **Background** too (Block Options): the box color, the main or accent color, dark, or any color. Text turns light or dark by itself so it stays readable.
- **Communities:** in Items → Categories, turn on **These Are Communities** for a category like Towns (it gets the star shape if it had none). Add a place for each town; its Text is the town's history (## headings and **bold** work) and its Short Preview is the line on the website. On any place, story or photo spot, **In Community** says which town it belongs to (unlike **Inside a Group**, which folds markers into one until it's opened, In Community hides nothing): its card shows "In Aimwell", and the town's card lists everything in it. Unlike Part Of, nothing gets hidden. The website's **Communities** block shows a few towns (a new mix each visit, or the first ones A to Z; you pick how many) with a **See All** button to a page listing every town A to Z. Each town's card has a **What's here** link, and each town's page shows its history and photos, then **What's Here**: every place, story and photo spot set In Community there, plus anything else within a few miles that isn't set to another town, nearest first, with Places / Stories / Photo Spots filters. How far counts is one setting (**What's Here Reaches**, in the Communities block's settings; 3 miles to start), shared with the map's town cards.
- **Stories and Photo Spots on the map:** with no category they're small round markers, a sparkle for stories and a camera for Photo Spots, so places stay the main thing. Give one a category and it takes that category's full-size look instead. They wait until the map is zoomed in to a town (Look → Feature Switches → **Stories and Photo Spots Appear**: town, streets, or always); visitors can show them sooner with the **Stories & Photo Spots** chip, and one that's opened, searched for or linked to always shows.
- **Photo Spots:** a strip of photos from your Photo Spots (Items → + Photo Spot), headed "Best views in {place}" or whatever you type. Tapping one opens its card with See It on the Map.
- **Map + Random Places:** a picture of your map with an **Explore** button, and random places that have photos, new on every visit. Tapping one opens its card on the website, with **See It on the Map**.
- **Explore opens the map full screen** on top of the website. **Back** steps back, **Close** returns to the page. Inside a building, **See More** steps out to the whole map.
- **Stories** are the map's stories (Items, **+ Story**), shown as articles with their own page, photos, source, and Next in the series. In any text, a blank line starts a paragraph, a line starting with `##` is a heading, and `**two stars**` make words bold.
- **Events are your Happenings**, with a What's On strip for anything on now or this week. With nothing this week, the strip shows the next ones coming up (its settings say how far ahead to look). A small count beside **Events** in the menu shows how many are coming up in the next 7, 14 or 30 days, and hides itself at zero.
- **Plan Your Visit** is for planning a real trip: places to eat, stay and so on, grouped by category with the category's color. Each place shows its photo, its Short Preview (or the start of its text), its address, today's hours and **Open** or **Closed** right now, in the place's time zone. Visitors can tap **Open now** to see only what's open. The places are ordinary map places: pick the categories in the block's settings.
- **Hidden on the Map Until Turned On** (a category setting, in Items): for Food, Lodging and the like. They start switched off on the map so it stays uncrowded; visitors turn them on under **Also show**, next to the category switches, and opening one of their places shows the category. These categories also stay out of the random Places to Discover.
- **A place's hours:** type them (`Mon–Fri 11 AM – 9 PM; Sat 8 AM – 2 PM; Sun Closed`) or use **Set Day by Day**, which handles lunch-and-dinner hours and closing after midnight. The line under the box says whether the website can read them for Open Now. Words like "Call ahead" still show, just without Open or Closed.
- **Text and Photo** blocks can carry a button, for example "How Can I Help?" linking to a cemetery survey.
- **Search:** a search box over the places and stories on your map. Name it what fits, like **Find a Game** or **Search the Collection**, and set the gray words in the box.
  - **Look Through These Categories** limits it, for example to the games and not the snack bar. Nothing ticked means everything.
  - **A Button for Each Category** puts buttons under the box (Pinball, Racing, Fighting). Tapping one shows all of that kind.
  - **Before Anyone Types** can show nothing, or everything (A to Z, newest added first, or by Year Start). Everything turns the block into a full list, like All Our Games, that visitors narrow down.
  - It looks through names, **Other Names** (nicknames, other titles: "SS3000" finds Super Sprint 3000), the Short Preview and description, categories, tags, the group, the floor and the year.
  - A result opens the place's card, with **See It on the Map**. Enter in the box jumps to the first result.
- **Announcements:** notices with dates, like road closures, meetings and news. Each one shows from its **Show From** date through its **Until** date, then hides itself; blank means right away, or until you remove it. **Important** ones also show in a red bar across the top of the page. The block hides itself when nothing is current.
- **Timeline:** dates down a line, each with what happened, an optional photo and a link. It sorts by the first number in the date (1837, 1890s, June 1, 1903), or keeps your order. It can also add the map's **stories** (or **places and stories**) that have a **Year Start**, with their Short Preview, photo and a link to the story or the map. It shows 12 dates, then a **Show All** button.
- **Schedule by Day:** your Happenings, day by day, with a tab for each day and the times, names and links. Give it the event's **First Day** and **Last Day** (the Event starting blocks set them a month ahead, to change). Without dates, it shows the next 7 days. Something running longer than a week, like a season or an exhibit, is listed once on the first day rather than every day. What's on right now is marked **Now**. Its settings can copy its dates to the header's countdown.
- **Trail Conditions:** each trail (or each tour and trail) with **Open**, **Use Caution** or **Closed**, a short note, the date it was last updated, and a Start button. It also gives a count, like "3 of 5 open". Set conditions in the **Tours and Trails** panel: open a trail, then **Conditions**. Changing the condition or the note updates the date; **Still the Same Today** updates it without a change. The map's trail cards show the same condition.
- Everything goes into `data/website.json` and is published with the map.

## Embedding

The editor's Look panel, under **Embed on Another Site**, gives you one line of code to paste into another website.

The page around an embedded map can also steer it, for example opening a place or starting a tour from a button. `website.html` does this for its exhibit and tour buttons; the commands are listed at the end of `app/core.js` under "Talking to the page this map is embedded in."
