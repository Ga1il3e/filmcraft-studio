# FilmCraft Studio — setup (about 15 minutes, once)

What's already done: the database (Supabase project **filmcraft-admin**), the Drive library folder
(**FilmCraft-Library** in susabhq@gmail.com's Drive), the sync script and the app.

## 1. Supabase: two settings (dashboard: https://supabase.com/dashboard/project/jwxrohqrbskfvfswzqpw)
1. **Authentication → Sign In / Providers → Email**: turn **off** "Confirm email", then Save.
   (Free-plan Supabase can only email members of your Supabase team, so the app uses passwords.)
2. **Project Settings → API Keys → Secret keys**: copy the secret key (starts `sb_secret_`).
   Never paste it into a chat, a doc or anything inside `E:\FilmCraft`.

## 2. The sync on the PC
1. Create the folder `C:\Users\<you>\.filmcraft\` and in it a file `sync.env` (copy `_tools\sync.env.example`),
   and paste the secret key after `SUPABASE_SERVICE_KEY=`.
2. Double-click `E:\FilmCraft\Projects\_tools\run_sync.cmd`. The first run loads all videos into the app
   and copies the finished files into `G:\My Drive\FilmCraft-Library`. Check `_tools\sync.log`:
   it should say `database: 30 videos synced` and a number of files copied.
3. Make it run by itself every hour: open **Command Prompt** and paste
   `schtasks /Create /TN "FilmCraft sync" /TR "E:\FilmCraft\Projects\_tools\run_sync.cmd" /SC HOURLY /F`

## 3. Let the app play the videos (Google Apps Script, on susabhq@gmail.com)
1. Open https://script.google.com → **New project**, name it "FilmCraft Drive IDs".
2. Replace the code with `_tools\drive_ids.gs`.
3. ⚙️ **Project Settings → Script properties**: add `SUPABASE_URL` = `https://jwxrohqrbskfvfswzqpw.supabase.co`,
   `SUPABASE_SERVICE_KEY` = the secret key, `LIBRARY_FOLDER_ID` = `1S1MtGeV8QskBTyhP8vXxY9nUj3T8CdM4`.
4. Back in the editor, choose the function **installTrigger** → **Run** → allow the permissions.
   From then on it links new Drive files every 10 minutes.

## 4. Put the app online
The app is one file: `E:\FilmCraft\Projects\_app\index.html`.
- **Quick and free:** go to https://app.netlify.com/drop and drag the `_app` folder onto the page.
  You get a link like `https://something.netlify.app` that works on phones. (Sign up free to keep it.)
- Or just double-click `index.html` on the PC to use it locally.

## 5. First sign-in
Open the app → **Create account** with **susabhq@gmail.com** (already invited as admin) and a password.
Then go to **Team** and invite the other admins (and clinic viewers) by email; they choose **Create account** with that email.

## 6. AI worker (Claude directs, Google AI Studio draws)
1. Get a key at https://aistudio.google.com → **Get API key**. Add a line `GEMINI_API_KEY=...` to `_tools\.secrets\sync.env`.
2. Test it: `python E:\FilmCraft\Projects\_tools\ai_worker.py --test` makes one image next to the script.
3. Keep it running: double-click `_tools\run_ai_worker.cmd` (it checks for queued jobs every minute), or make it start at logon:
   `schtasks /Create /TN "FilmCraft AI worker" /TR "E:\FilmCraft\Projects\_tools\run_ai_worker.cmd" /SC ONLOGON /F`
4. Generated images, clips and voices land in `G:\My Drive\FilmCraft-Library\<Client>\Assets\` and show up in the app under **AI studio**.
   Re-paste `_tools\drive_ids.gs` into the Apps Script project once (it now links AI assets too) and run `installTrigger` again.

## 7. Phone
Open the app link in Chrome or Safari on the phone → **Add to Home Screen**. It installs like an app.
