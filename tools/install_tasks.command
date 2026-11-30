#!/bin/bash
# Registers the two FilmCraft background jobs with launchd and runs the sync once now.
# Safe to run again. macOS equivalent of install_tasks.cmd.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AGENTS="$HOME/Library/LaunchAgents"
mkdir -p "$AGENTS"
chmod +x "$HERE"/*.command

plist () {   # name, program, extra-schedule-xml
  cat > "$AGENTS/$1.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$1</string>
  <key>ProgramArguments</key><array><string>$2</string></array>
  <key>StandardErrorPath</key><string>$HERE/launchd.log</string>
  <key>StandardOutPath</key><string>$HERE/launchd.log</string>
$3
</dict></plist>
EOF
  launchctl unload "$AGENTS/$1.plist" 2>/dev/null
  launchctl load  "$AGENTS/$1.plist"
}

plist "com.filmcraft.sync" "$HERE/run_sync.command" \
  "  <key>StartInterval</key><integer>900</integer>"
plist "com.filmcraft.aiworker" "$HERE/run_ai_worker.command" \
  "  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>"

launchctl start com.filmcraft.sync
{ echo "com.filmcraft.sync    every 15 minutes"; echo "com.filmcraft.aiworker at login"; \
  launchctl list | grep filmcraft; } > "$HERE/tasks.status.txt" 2>&1

echo
echo "Both jobs registered and started. The sync runs every 15 minutes, so a"
echo "finished film reaches the app while you are still looking at it."
echo
read -n 1 -s -r -p "Press any key to close."
