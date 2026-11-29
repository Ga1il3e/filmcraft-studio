/**
 * FilmCraft: link Drive files to the admin app.
 * Runs inside Google Apps Script on the account that owns FilmCraft-Library (susabhq@gmail.com).
 * Every 10 minutes it finds deliverables and posters without a Drive file id, looks the file up
 * by its path under FilmCraft-Library, and writes the id to the database so the app can play it.
 *
 * Setup (once): Project Settings -> Script properties:
 *   SUPABASE_URL          https://jwxrohqrbskfvfswzqpw.supabase.co
 *   SUPABASE_SERVICE_KEY  (Supabase -> Project settings -> API keys -> secret key)
 *   LIBRARY_FOLDER_ID     1S1MtGeV8QskBTyhP8vXxY9nUj3T8CdM4
 * Then run installTrigger() once and approve the permissions.
 */
function cfg_() {
  var p = PropertiesService.getScriptProperties();
  return { url: p.getProperty('SUPABASE_URL'), key: p.getProperty('SUPABASE_SERVICE_KEY'), root: p.getProperty('LIBRARY_FOLDER_ID') };
}
function api_(c, method, path, body) {
  var r = UrlFetchApp.fetch(c.url + path, {
    method: method, muteHttpExceptions: true, contentType: 'application/json',
    headers: c.key.indexOf('sb_') === 0 ? { apikey: c.key, Prefer: 'return=minimal' } : { apikey: c.key, Authorization: 'Bearer ' + c.key, Prefer: 'return=minimal' },
    payload: body ? JSON.stringify(body) : undefined
  });
  if (r.getResponseCode() >= 300) throw new Error(method + ' ' + path + ' -> ' + r.getResponseCode() + ' ' + r.getContentText());
  var t = r.getContentText();
  return t ? JSON.parse(t) : null;
}
var cache_ = {};
function fileAt_(root, path) {
  var parts = path.split('/'); var folder = root;
  for (var i = 0; i < parts.length - 1; i++) {
    var key = folder.getId() + '/' + parts[i];
    if (!(key in cache_)) { var it = folder.getFoldersByName(parts[i]); cache_[key] = it.hasNext() ? it.next() : null; }
    folder = cache_[key];
    if (!folder) return null;
  }
  var files = folder.getFilesByName(parts[parts.length - 1]);
  return files.hasNext() ? files.next() : null;
}
function syncDriveIds() {
  var c = cfg_(); var root = DriveApp.getFolderById(c.root); var linked = 0;
  var rows = api_(c, 'get', '/rest/v1/deliverables?select=id,drive_path&drive_file_id=is.null&is_current=eq.true&will_post=eq.true&limit=200') || [];
  rows.forEach(function (d) {
    var f = d.drive_path && fileAt_(root, d.drive_path);
    if (f) { api_(c, 'patch', '/rest/v1/deliverables?id=eq.' + d.id, { drive_file_id: f.getId() }); linked++; }
  });
  var posters = api_(c, 'get', '/rest/v1/posters?select=id,client_id,feed_file_name,story_file_name,feed_drive_file_id,story_drive_file_id&or=(feed_drive_file_id.is.null,story_drive_file_id.is.null)&limit=200') || [];
  posters.forEach(function (p) {
    var patch = {};
    if (!p.feed_drive_file_id && p.feed_file_name) { var f = fileAt_(root, p.client_id + '/Posters/' + p.feed_file_name); if (f) patch.feed_drive_file_id = f.getId(); }
    if (!p.story_drive_file_id && p.story_file_name) { var s = fileAt_(root, p.client_id + '/Posters/' + p.story_file_name); if (s) patch.story_drive_file_id = s.getId(); }
    if (Object.keys(patch).length) { api_(c, 'patch', '/rest/v1/posters?id=eq.' + p.id, patch); linked++; }
  });
  var jobs = api_(c, 'get', '/rest/v1/asset_jobs?select=id,result_drive_path&status=in.(done,approved)&result_drive_file_id=is.null&result_drive_path=not.is.null&limit=200') || [];
  jobs.forEach(function (j) {
    var f = fileAt_(root, j.result_drive_path);
    if (f) { api_(c, 'patch', '/rest/v1/asset_jobs?id=eq.' + j.id, { result_drive_file_id: f.getId() }); linked++; }
  });
  Logger.log('linked ' + linked + ' files');
}
function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'syncDriveIds') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('syncDriveIds').timeBased().everyMinutes(5).create();
  syncDriveIds();
}
