---
title: Your diagrams and saving
description: Where your diagrams are kept, how they save themselves, how to keep one in a file, and how to get work back after a crash, a conflict or a full browser.
---

Where a diagram is kept depends on where you use DBTableSketch.

- **On this site**, diagrams stay on your computer: in the browser's
  storage, or in a file you choose. Nothing is uploaded.
- **On a self-hosted server**, diagrams are saved on the server. See
  [Saving on a server](#saving-on-a-server). A server's
  [playground](../self-hosting/accounts-and-settings.md#the-playground), at
  `/draw`, needs no account and works as this site does.

Until you reach that section, this page is about this site and the
playground.

## Choose where new diagrams go

On your first visit, the app asks **Where should new diagrams be saved?**

| Answer | A new diagram is |
| --- | --- |
| **This device** (Chrome and Edge) | A file in a folder you pick when you create it, with a copy in this browser |
| **Browser** | Saved in this browser right away |
| **Decide later** | Not saved until you press **Save**, which then asks where |

**Preferences**, on the list of your diagrams and in the **File** menu,
changes the answer and turns the question off.

A diagram in the browser is only in that browser. Another browser, a private
window or another computer does not see it, and clearing the browser's data
for this site deletes it. Keep a file of anything that matters.

## Save

**File > Save** (Ctrl+S, or Cmd+S on a Mac) saves to the place the diagram
already has. If it has none yet, for example because you opened an `.sql`
file, **Save as** opens instead.

The top bar says how things stand: `not saved yet`, `unsaved changes`, or
when and where the diagram was last saved. Click it to save.

### Autosave

Once a diagram has been saved, it saves itself about a second after you stop
editing, and at least every 20 seconds while you keep going. Turn this off
with **File > Autosave**; this browser remembers the choice.

Autosave does not run while the diagram is read-only, and it does not
download files.

## Keep a diagram in a file

**File > Save as** (Ctrl+Shift+S, or Cmd+Shift+S on a Mac) asks for a file
name and a place. The place becomes the one **Save** uses from then on.

| Place | Browsers | What Save does |
| --- | --- | --- |
| **This device** | Chrome and Edge | Writes the file in the folder you picked, and a copy in this browser |
| **Browser** | All | Keeps the diagram in this browser only |
| **Download** | Those without **This device**, such as Firefox and Safari | Keeps the diagram in this browser and downloads the file again |

Files end in `.dbts.json`. They are plain text in a fixed order, so saving a
diagram you have not changed writes the same file again. That makes them
easy to compare and to keep in Git. [Diagram file format](../reference/file-format.md)
says what is in them.

### Linked files

With **This device**, the diagram is linked to its file. A `.dbts.json` file
you open in Chrome or Edge is linked too. The file's name shows beside the
diagram's name, on its card in the list and at the top of the **File** menu.

- **After you reload the page**, the browser wants your permission before it
  writes the file again. Until you press **Save** or click the save status,
  autosave writes only the copy in the browser.
- **If the file was moved or deleted, or the browser may not write it**, the
  diagram is still saved in the browser and stays marked as unsaved. Use
  **Save as** to write it somewhere else.
- **To stop writing to the file**, choose **File > Unlink file**. The file
  stays on your computer.

### When the file changed on disk

If something else changed the file, such as Git, a text editor or another
computer, **Save** does not write over it. It asks:

- **Open the file's version** shows what is in the file. The changes you
  made here since are dropped.
- **Overwrite** replaces the file with the diagram you see.
- **Cancel** writes nothing.

Autosave never asks. It leaves the changed file alone and saves in the browser
only. A message says so once for each change of the file, and its **Decide...**
button asks the question above. Until you answer it, the top bar keeps saying
`unsaved changes`.

### Use a folder that syncs

Pick a folder that a cloud storage program keeps in sync, and the file
reaches your other computers. DBTableSketch only writes the file; the
program does the rest.

On the other computer, open the file with **File > Open > This device**. A
diagram opened from the list shows that browser's own copy, which can be
older than the file. When the browser may read the file without asking you, a
message says that the file changed, with **Open the file's version**. Let the program finish syncing before you switch
computers, and do not edit the diagram on both at the same time.

## Open a diagram

- **From the list**: click its card.
- **From a file**: click **Open file** on the list, choose **File > Open >
  This device** (Ctrl+O, or Cmd+O on a Mac), or drop the file on the page.
- **From the editor**: **File > Open > Browser** lists the diagrams saved in
  this browser.

Opening an `.sql`, `.dbml` or Rails `schema.rb` file makes a new diagram
from it. Saving never writes over that file. [Import](./import.md) has what is
read and what is left out.

If the open diagram has unsaved changes, the app asks first: **Save and
open**, **Don't save**, or **New window** to keep both open. Hold Shift while
you drop a file to open it in a new tab.

The app opens the diagram you had open last. To get back to the list,
choose **File > Close** or click the logo at the top left.

## Name, copy and delete

- **Rename** a diagram from the `...` menu on its card, or in **File >
  Diagram settings** (Ctrl+comma, or Cmd+comma on a Mac), which also has a
  description.
- **File > Make a copy** makes **A new diagram** named "Copy of" and the
  name, or adds the tables, groups and notes to another diagram with **Add
  to a saved diagram**. If a table name is already used there, **Keep both**
  renames the copied table and **Override existing** replaces the one that
  was there.
- **Delete** a diagram from the `...` menu on its card. This also deletes its
  unsaved changes and its [versions](./versions.md), and cannot be undone.
  Files on your computer are not touched.

## Get your work back

### You closed the tab, or the browser stopped

About a second after each change, the app keeps a recovery copy in the
browser. If there were unsaved changes, opening the diagram again offers
**Restore changes** or **Discard**. Restored changes are not saved yet, so
press **Save**.

### You are leaving with unsaved changes

Inside the app you can choose **Save**, **Don't save** or **Cancel**. When
you close or reload the tab, the browser asks its own question.

### The diagram is open in another tab

Only one tab can edit a diagram. The other one is read-only and says **This
diagram is open in another tab, so it is read-only here.** Click **Edit
here** to edit in this tab; the other then turns read-only.

### The editor stopped and restarted

The editor restarts by itself and opens the diagram from its recovery copy.
A change from the last second may be missing, and the undo history is gone.
If it keeps stopping, reload the page and choose **Restore changes**.

### The browser is full, or does not store anything

**Save** says so and offers **Save as**, so that you can keep the diagram in
a file.

- **Full**: delete diagrams or versions you no longer need, or clear the data
  of other sites.
- **Blocked**: private windows and some privacy settings do this. Allow site
  data for this page.

A browser may also clear stored data when the disk runs low. The first time
you save, the app asks the browser not to. If the browser refuses, the list
of your diagrams says so. Keep a file then.

### The file is from a newer version

A diagram saved by a newer DBTableSketch opens read-only, so that nothing in
it gets lost. You can look at it, search it and export it. To edit it,
update DBTableSketch; on this site, reload the page.

## Saving on a server

On a self-hosted server you sign in, and **Save** always saves to the server.
There is no **Save as**, and files are not linked. To keep a file of your
own, choose **File > Export** and then [**JSON**](./export.md#json). **Open file** reads it
again.

### Autosave on a server

Autosave is a setting of each diagram, the same in every browser, in **File >
Diagram settings**. It is on for a new diagram: it saves about a second after
you stop editing, and also when you switch to another tab. **Save at least
every** sets the longest wait while you keep editing: 20 seconds, 1 minute or
5 minutes.

With autosave on, going back to your diagrams saves first. With it off, the
app asks.

### The server did not save

The top bar says `not saved`. Point at it to read the reason. Your changes
stay in the tab, with a recovery copy in this browser, and autosave keeps
trying.

- **The server cannot be reached**: leave the tab open until the connection
  is back.
- **Sign in to continue**: your session ended. Sign in from another tab, then
  press **Save** here.
- **The diagram is larger than this server takes**: the limit is 64 MiB
  unless the person who runs the server
  [changed it](../self-hosting/configuration.md#larger-diagrams). Ask them to
  raise it, or
  export the diagram as **JSON** to keep your changes.

### Saved somewhere else

If the diagram was saved from another browser or computer since you opened
it, saving does not write over that version. **Saved somewhere else** asks:

- **Save as a copy** keeps what you have here as a new diagram. The other
  version stays as it is.
- **Reload** opens the version on the server and drops your changes here.

You can close the question to look around first. Nothing is saved until you
answer it; pressing **Save** shows it again.

### From the playground to your account

A diagram drawn at `/draw` is only in your browser. **Save to account**, in
the top bar and the **File** menu, moves it to the server. Its
[versions](./versions.md) are not moved: if it has any, the app asks first,
and they stay in the browser with the copy last saved there.
