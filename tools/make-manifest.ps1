# Writes files.json in each folder under data\ (the list of files the page may read there).
# GitHub Pages cannot list a folder, so the page reads this list instead.
# Run it after adding, removing or replacing files in data\.
param([string]$Root = (Join-Path $PSScriptRoot '..\data'))

Get-ChildItem -LiteralPath $Root -Directory -Recurse | ForEach-Object {
    $dir = $_
    $items = @(Get-ChildItem -LiteralPath $dir.FullName | Where-Object { $_.Name -ne 'files.json' } | Sort-Object Name | ForEach-Object {
        if ($_.PSIsContainer) { [ordered]@{ name = $_.Name; kind = 'directory'; size = 0 } }
        else { [ordered]@{ name = $_.Name; kind = 'file'; size = $_.Length } }
    })
    $json = if ($items.Count -eq 0) { '[]' } else { ConvertTo-Json -InputObject $items -Depth 3 }
    [IO.File]::WriteAllText((Join-Path $dir.FullName 'files.json'), $json, (New-Object Text.UTF8Encoding $false))
    "{0}: {1} entries" -f $dir.Name, $items.Count
}
