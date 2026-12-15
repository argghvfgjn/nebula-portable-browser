param(
    [Parameter(Mandatory = $true)]
    [string]$SourceDir,

    [string]$AppName = "Nebula Browser",
    [string]$AppShortName = "Nebula",
    [string]$VendorName = "Nebula Project"
)

$ErrorActionPreference = "Stop"

$brandingDir = Join-Path $SourceDir "browser\branding\unofficial"
if (-not (Test-Path $brandingDir)) {
    throw "Branding directory not found: $brandingDir"
}

$configureSh = Join-Path $brandingDir "configure.sh"
$configureContent = @"
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

MOZ_APP_DISPLAYNAME="$AppName"
MOZ_MACBUNDLE_ID=nebulabrowser
"@
[System.IO.File]::WriteAllText($configureSh, ($configureContent -replace "`r`n", "`n") + "`n", [System.Text.UTF8Encoding]::new($false))

$brandFtl = Join-Path $brandingDir "locales\en-US\brand.ftl"
$brandFtlContent = @"
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

-brand-shorter-name = $AppShortName
-brand-short-name = $AppName
-brand-shortcut-name = $AppName
-brand-full-name = $AppName
-brand-product-name = $AppName
-vendor-short-name = $VendorName
trademarkInfo = { " " }
"@
[System.IO.File]::WriteAllText($brandFtl, ($brandFtlContent -replace "`r`n", "`n") + "`n", [System.Text.UTF8Encoding]::new($false))

$brandProps = Join-Path $brandingDir "locales\en-US\brand.properties"
$brandPropsContent = @"
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

brandShorterName=$AppShortName
brandShortName=$AppName
brandFullName=$AppName
"@
[System.IO.File]::WriteAllText($brandProps, ($brandPropsContent -replace "`r`n", "`n") + "`n", [System.Text.UTF8Encoding]::new($false))

Write-Host "Applied branding override: AppName='$AppName', AppShortName='$AppShortName'"
