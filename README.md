# Nebula Portable Browser (Artifact Build)

Minimal configuration and GitHub Actions workflow to build a Windows x64 portable ZIP of a custom-named browser (`Nebula Browser`) using upstream `mozilla-firefox/firefox` Artifact Builds (`--enable-artifact-builds`).

## Files

- `.github/workflows/build.yml` — GitHub Actions workflow running on `windows-latest`
- `mozconfig` — Minimal Firefox Artifact Build configuration (`--enable-artifact-builds`, `--with-branding=browser/branding/unofficial`)
- `scripts/apply-branding.ps1` — Overrides only the application display name in `browser/branding/unofficial/` (`configure.sh`, `brand.ftl`, `brand.properties`)
- `scripts/make-portable-zip.ps1` — Repackages the `mach package` Windows ZIP with `launch-portable.bat` into `NebulaBrowser-portable-win64.zip`

## Usage

Run the **Build Windows Portable Browser (Artifact)** workflow from the **Actions** tab (or push to `main`), then download the `NebulaBrowser-portable-win64` artifact.
Extract the ZIP and run `launch-portable.bat`.
