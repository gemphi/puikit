# Point the A records in record.tsv at the server's address, through
# GoDaddy's API. The key and secret are read from this PowerShell window
# ($env:GODADDY_KEY, $env:GODADDY_SECRET, which the person sets there),
# never from a file. Without -Apply it only says what it would change.
# Usage: deploy\dns\godaddy.ps1 [-Apply]
param([switch]$Apply)
$ErrorActionPreference = 'Stop'
if (-not $env:GODADDY_KEY -or -not $env:GODADDY_SECRET) { throw 'Set $env:GODADDY_KEY and $env:GODADDY_SECRET in this window first.' }
$rows = Get-Content "$PSScriptRoot\record.tsv" | Where-Object { $_ -and -not $_.StartsWith('#') } | ForEach-Object { , ($_ -split "`t") }
$address = ($rows | Where-Object { $_[0] -eq 'address' } | Select-Object -First 1)[1]
$head = @{ Authorization = "sso-key $($env:GODADDY_KEY):$($env:GODADDY_SECRET)"; Accept = 'application/json' }
$api = 'https://api.godaddy.com/v1/domains'
# One record of one address, as GoDaddy takes it.
$body = '[{"data":"' + $address + '","ttl":600}]'
foreach ($row in $rows | Where-Object { $_[0] -ne 'address' }) {
  $domain, $name = $row[0], $row[1]
  try {
    $now = @(Invoke-RestMethod "$api/$domain/records/A/$name" -Headers $head)
  } catch {
    "{0,-14} {1,-4} not read: {2} {3}" -f $domain, $name, $_.Exception.Response.StatusCode.value__, $_.ErrorDetails.Message
    continue
  }
  $was = ($now | ForEach-Object { $_.data }) -join ','
  $said = switch ($true) {
    { $now.Count -eq 0 } { 'has no A record, left as it is'; break }
    { $was -eq $address } { "already $address"; break }
    { -not $Apply } { "$was -> $address (not changed: add -Apply)"; break }
    default {
      Invoke-RestMethod -Method Put "$api/$domain/records/A/$name" -Headers $head -ContentType 'application/json' -Body $body | Out-Null
      "$was -> $address"
    }
  }
  "{0,-14} {1,-4} {2}" -f $domain, $name, $said
}
