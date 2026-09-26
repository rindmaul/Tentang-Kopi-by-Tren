# Blender setup

Verified: Blender 5.2.2 LTS (Microsoft Store installation).

Working command-line entry point:

`C:\Users\ASUS\AppData\Local\Microsoft\WindowsApps\blender-launcher.exe`

The direct executable under Program Files/WindowsApps returned Access denied, including outside the sandbox. The official WindowsApps launcher successfully ran a background Python expression with --background --factory-startup --python-expr and wrote output/blender-setup-check.txt. Do not modify WindowsApps permissions. The launcher can return before Blender finishes; check output files and completion markers for future builds.

Installed skill directories:

- C:/Users/ASUS/.codex/skills/blender-to-web (cth9191/blender-to-web, ref codex/blender-to-web-workflow)
- C:/Users/ASUS/.codex/skills/blender-agent-studio (ifBars/blender-agent-studio, ref main; umbrella with bundled specialist workflows)

Installation mode: skills only; no MCP server registered. Read the relevant installed SKILL.md before modeling or export work.

Product reference sheets and their prompts: Assets/3d-reference/. Original photos remain the authority for product details. Product dimensions and unseen surfaces have not been measured.
