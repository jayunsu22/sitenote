# 현장 영상 정리 - 휴대폰(또는 PC 폴더)의 영상을 현장별 폴더로 옮겨 담는 창.
# 윈도우에 원래 있는 PowerShell 5.1 로 돈다. 고친 뒤에는 python3 build.py 로 zip 을 다시 만든다.
# 휴대폰 원본은 절대 지우지 않는다(다시 못 찍는 영상). PC 폴더에서 고른 것만 진짜로 옮긴다.
param([switch]$Install)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, Microsoft.VisualBasic

$script:Home2 = Join-Path $env:USERPROFILE 'VideoSorter'
$script:ConfigFile = Join-Path $script:Home2 'folder.txt'
$script:LedgerFile = Join-Path $script:Home2 'imported.txt'
$script:Stages = @('전', '작업중', '후')
$script:VideoExt = @('.mp4', '.mov', '.m4v', '.3gp', '.mkv', '.avi', '.webm', '.mts', '.insv', '.360')
$script:TempName = '_받는중'

# ---------- 폴더 이름 ----------
function Get-SafeName([string]$text) {
    foreach ($c in [IO.Path]::GetInvalidFileNameChars()) { $text = $text.Replace([string]$c, ' ') }
    $text = ($text -replace '\s+', ' ').Trim().Trim('.').Trim()
    if ($text.Length -gt 60) { $text = $text.Substring(0, 60).Trim() }
    return $text
}

function Get-VideoRoot {
    if (Test-Path -LiteralPath $script:ConfigFile) {
        $saved = ([IO.File]::ReadAllText($script:ConfigFile)).Trim()
        if ($saved) { return $saved }
    }
    return (Join-Path ([Environment]::GetFolderPath('MyVideos')) '현장영상')
}

function Set-VideoRoot([string]$path) {
    [void][IO.Directory]::CreateDirectory($script:Home2)
    [IO.File]::WriteAllText($script:ConfigFile, $path)
}

# 목록에서 고른 현장이면 그 폴더, 새 이름이면 '날짜_이름'
function Get-SiteFolderName([string]$root, [string]$typed, [datetime]$day) {
    $name = Get-SafeName $typed
    if (-not $name) { return '' }
    if (Test-Path -LiteralPath (Join-Path $root $name) -PathType Container) { return $name }
    if ($name -match '^\d{4}-\d{2}-\d{2}_') { return $name }
    return ('{0:yyyy-MM-dd}_{1}' -f $day, $name)
}

function New-SiteFolders([string]$root, [string]$site) {
    $dir = Join-Path $root $site
    foreach ($s in $script:Stages) { [void][IO.Directory]::CreateDirectory((Join-Path $dir $s)) }
    return $dir
}

function Get-SiteList([string]$root) {
    if (-not (Test-Path -LiteralPath $root)) { return @() }
    return @(Get-ChildItem -LiteralPath $root -Directory | Where-Object { -not $_.Name.StartsWith('_') } |
        Sort-Object Name -Descending | ForEach-Object { $_.Name })
}

function Get-FreePath([string]$dir, [string]$name) {
    $base = [IO.Path]::GetFileNameWithoutExtension($name)
    $ext = [IO.Path]::GetExtension($name)
    $path = Join-Path $dir $name
    $n = 2
    while (Test-Path -LiteralPath $path) { $path = Join-Path $dir "${base}_$n$ext"; $n++ }
    return $path
}

# ---------- 영상 찾기 ----------
# 갤럭시 파일 이름(20270101_093012.mp4)에 찍은 시각이 있다. 없으면 파일 날짜.
function Get-ShotTime([string]$name, $fallback) {
    if ($name -notmatch '^PXL_' -and $name -match '(20\d{6})[_-]?(\d{6})') {
        $t = [datetime]::MinValue
        if ([datetime]::TryParseExact($Matches[1] + $Matches[2], 'yyyyMMddHHmmss', [Globalization.CultureInfo]::InvariantCulture,
                [Globalization.DateTimeStyles]::None, [ref]$t)) { return $t }
    }
    if ($fallback -is [datetime] -and $fallback.Year -gt 2000) { return $fallback }
    return $null
}

function New-Video($name, $time, $size, $kind, $item, $path) {
    if ($null -eq $time) { $time = Get-Date }
    return [pscustomobject]@{ Name = $name; Time = $time; Size = [long]$size; Kind = $kind; Item = $item; Path = $path
        Key = "$name|$size"; Stage = ''; State = '' }
}

function Get-ShellProp($item, [string]$prop) {
    try { return $item.ExtendedProperty($prop) } catch { return $null }
}

function ConvertTo-Video($item) {
    # 탐색기가 확장자를 숨기면 Name 에 확장자가 없다 → System.FileName 을 본다
    $name = [string]$item.Name
    $ext = [IO.Path]::GetExtension($name).ToLower()
    if ($script:VideoExt -notcontains $ext) {
        if ($ext -match '^\.(jpe?g|png|heic|gif|dng|webp)$') { return $null }
        $full = [string](Get-ShellProp $item 'System.FileName')
        if ($script:VideoExt -notcontains [IO.Path]::GetExtension($full).ToLower()) { return $null }
        $name = $full
    }
    $size = -1
    $s = Get-ShellProp $item 'System.Size'
    if ($s) { $size = [long]$s } elseif ($item.Size -gt 0) { $size = [long]$item.Size }
    $when = Get-ShotTime $name $null
    if ($null -eq $when) {
        $d = Get-ShellProp $item 'System.DateModified'
        if ($d -is [datetime]) { $d = [datetime]::SpecifyKind($d, 'Utc').ToLocalTime() } else { $d = $null }
        $when = Get-ShotTime $name $d
    }
    return (New-Video $name $when $size 'phone' $item '')
}

function Find-ShellVideos($folder, [int]$depth, [scriptblock]$tick) {
    foreach ($item in $folder.Items()) {
        & $tick
        if ($item.IsFolder) {
            if ($depth -gt 0 -and -not ([string]$item.Name).StartsWith('.')) { Find-ShellVideos $item.GetFolder ($depth - 1) $tick }
        } else {
            $v = ConvertTo-Video $item
            if ($v) { $v }
        }
    }
}

# 내 PC 에서 드라이브가 아닌 것 = 휴대폰. 그 안 저장공간의 DCIM 을 찾는다.
function Find-PhoneCamera($shell) {
    $result = @{ Phone = ''; Folders = @() }
    foreach ($device in $shell.NameSpace(17).Items()) {
        if ($device.IsFileSystem -or -not $device.IsFolder) { continue }
        $found = @()
        try {
            foreach ($storage in $device.GetFolder.Items()) {
                if (-not $storage.IsFolder) { continue }
                foreach ($f in $storage.GetFolder.Items()) {
                    if ($f.IsFolder -and $f.Name -eq 'DCIM') { $found += $f.GetFolder }
                }
            }
        } catch { continue }
        if ($found.Count -gt 0) { return @{ Phone = [string]$device.Name; Folders = $found } }
        # 네트워크 장치도 여기 보일 수 있어서 휴대용 장치(usb)만 '잠긴 휴대폰'으로 본다
        if ([string]$device.Path -match 'usb#') { $result.Phone = [string]$device.Name }
    }
    return $result
}

function Get-FolderVideos([string]$dir) {
    foreach ($f in Get-ChildItem -LiteralPath $dir -File) {
        if ($script:VideoExt -contains $f.Extension.ToLower()) {
            New-Video $f.Name (Get-ShotTime $f.Name $f.LastWriteTime) $f.Length 'pc' $null $f.FullName
        }
    }
}

# ---------- 옮기기 ----------
function Test-FileReady([string]$path) {
    try { $s = [IO.File]::Open($path, 'Open', 'Read', 'None'); $s.Close(); return $true } catch { return $false }
}

# 휴대폰 → 빈 임시 폴더. 다 받은 것이 확인돼야만 경로를 돌려준다.
function Copy-FromPhone($shell, $video, [string]$temp, [scriptblock]$tick, [int]$stallSec = 90) {
    $shell.NameSpace($temp).CopyHere($video.Item, 16)
    $last = -1; $changed = Get-Date; $still = 0
    while ($true) {
        & $tick
        $file = Get-ChildItem -LiteralPath $temp -File -Force | Select-Object -First 1
        $len = -1
        if ($file) { $len = $file.Length }
        if ($len -ne $last) { $last = $len; $changed = Get-Date; $still = 0 } else { $still++ }
        if ($file -and $len -gt 0) {
            $need = 10                                   # 크기를 모르면 2초쯤 그대로인지 본다
            if ($video.Size -gt 0) { $need = 1 }
            $sizeOk = ($video.Size -le 0) -or ($len -eq $video.Size)
            if ($sizeOk -and $still -ge $need -and (Test-FileReady $file.FullName)) { return $file.FullName }
        }
        if (((Get-Date) - $changed).TotalSeconds -gt $stallSec) { throw '받다가 멈췄어요. 케이블과 휴대폰 화면을 확인해 주세요.' }
        Start-Sleep -Milliseconds 200
    }
}

function Import-Video($shell, $video, [string]$root, [string]$siteDir, [scriptblock]$tick, [int]$stallSec = 90) {
    $destDir = $siteDir
    if ($video.Stage) { $destDir = Join-Path $siteDir $video.Stage }
    [void][IO.Directory]::CreateDirectory($destDir)
    if ($video.Kind -eq 'pc') {
        $dest = Get-FreePath $destDir $video.Name
        if ([IO.Path]::GetPathRoot($video.Path) -eq [IO.Path]::GetPathRoot($dest)) {
            [IO.File]::Move($video.Path, $dest)
        } else {
            # 다른 드라이브면 복사 → 크기 확인 → 그다음에만 원래 것을 지운다
            [Microsoft.VisualBasic.FileIO.FileSystem]::CopyFile($video.Path, $dest, 'AllDialogs', 'ThrowException')
            if ((Get-Item -LiteralPath $dest).Length -ne $video.Size) { throw '복사한 크기가 달라요. 원래 파일은 그대로 있어요.' }
            [IO.File]::Delete($video.Path)
        }
        return $dest
    }
    $temp = Join-Path (Join-Path $root $script:TempName) ([guid]::NewGuid().ToString('N'))
    [void][IO.Directory]::CreateDirectory($temp)
    try {
        $got = Copy-FromPhone $shell $video $temp $tick $stallSec
        $dest = Get-FreePath $destDir $video.Name
        [IO.File]::Move($got, $dest)
        try { [IO.File]::SetLastWriteTime($dest, $video.Time) } catch { }
        return $dest
    } finally {
        try { [IO.Directory]::Delete($temp, $true); [IO.Directory]::Delete((Join-Path $root $script:TempName)) } catch { }
    }
}

function Get-Ledger {
    $set = New-Object 'System.Collections.Generic.HashSet[string]'
    if (Test-Path -LiteralPath $script:LedgerFile) { foreach ($l in [IO.File]::ReadAllLines($script:LedgerFile)) { [void]$set.Add($l) } }
    return , $set
}

function Add-Ledger($video) {
    [void][IO.Directory]::CreateDirectory($script:Home2)
    [IO.File]::AppendAllText($script:LedgerFile, $video.Key + "`r`n")
}

# ---------- 바탕화면 아이콘 ----------
function Install-Shortcut([string]$desktop) {
    $me = Join-Path $script:Home2 'video_sort.ps1'
    $tempLnk = Join-Path $script:Home2 'video_sort.lnk'     # 한글 이름으로 바로 못 만드는 PC 가 있어 만든 뒤 옮긴다
    $link = (New-Object -ComObject WScript.Shell).CreateShortcut($tempLnk)
    $link.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $link.Arguments = "-NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$me`""
    $link.WorkingDirectory = $script:Home2
    $link.WindowStyle = 7
    $link.IconLocation = (Join-Path $env:SystemRoot 'System32\imageres.dll') + ',18'
    $link.Save()
    $final = Join-Path $desktop '현장 영상 정리.lnk'
    Copy-Item -LiteralPath $tempLnk -Destination $final -Force
    Remove-Item -LiteralPath $tempLnk
    return $final
}

# ---------- 창 ----------
function Show-Message([string]$text) {
    [void][Windows.Forms.MessageBox]::Show($script:form, $text, '현장 영상 정리')
}

function Format-Size([long]$b) {
    if ($b -lt 0) { return '' }
    if ($b -ge 1GB) { return ('{0:0.0} GB' -f ($b / 1GB)) }
    return ('{0:0} MB' -f [math]::Max(1, $b / 1MB))
}

function Set-Status([string]$text) { $script:status.Text = $text; [Windows.Forms.Application]::DoEvents() }

function Set-Busy([bool]$busy) {
    $script:busy = $busy
    foreach ($c in $script:lockable) { $c.Enabled = -not $busy }
    $script:form.UseWaitCursor = $busy
}

function Get-CheckedVideos {
    return @($script:list.CheckedItems | ForEach-Object { $_.Tag })
}

function Update-Preview {
    $v = @(Get-CheckedVideos)
    $day = Get-Date
    if ($v.Count -gt 0) { $day = ($v | Sort-Object Time | Select-Object -First 1).Time }
    $site = Get-SiteFolderName $script:root $script:siteBox.Text $day
    if ($site) { $script:preview.Text = '저장될 곳:  ' + (Join-Path $script:root $site) }
    else { $script:preview.Text = '저장될 곳:  ' + $script:root + '  (현장 이름을 적어 주세요)' }
    $script:go.Text = "폴더 만들고 영상 $($v.Count)개 가져오기"
}

function Update-Sites {
    $keep = $script:siteBox.Text
    $script:siteBox.Items.Clear()
    foreach ($s in Get-SiteList $script:root) { [void]$script:siteBox.Items.Add($s) }
    $script:siteBox.Text = $keep
}

function Show-Videos {
    $ledger = Get-Ledger
    $limit = (Get-Date).Date.AddDays(-7)
    $all = @($script:videos | Sort-Object Time)
    $shown = $all
    if (-not $script:oldBox.Checked) { $shown = @($all | Where-Object { $_.Time -ge $limit }) }
    # 아직 안 가져온 것 가운데 마지막 촬영날 것만 처음에 체크해 둔다 (다른 날 개인 영상이 안 섞이게)
    $new = @($shown | Where-Object { -not $ledger.Contains($_.Key) })
    $lastDay = $null
    if ($new.Count -gt 0) { $lastDay = $new[-1].Time.Date }
    $script:filling = $true
    $script:list.BeginUpdate()
    $script:list.Items.Clear()
    foreach ($v in $shown) {
        $done = $ledger.Contains($v.Key)
        $v.State = ''
        if ($done) { $v.State = '가져왔음' }
        $row = New-Object Windows.Forms.ListViewItem($v.Time.ToString('MM/dd  HH:mm'))
        [void]$row.SubItems.Add($v.Stage)
        [void]$row.SubItems.Add((Format-Size $v.Size))
        [void]$row.SubItems.Add($v.Name)
        [void]$row.SubItems.Add($v.State)
        $row.Tag = $v
        $row.Checked = (-not $done) -and ($v.Time.Date -eq $lastDay)
        if ($done) { $row.ForeColor = [Drawing.Color]::Gray }
        [void]$script:list.Items.Add($row)
    }
    $script:list.EndUpdate()
    $script:filling = $false
    if ($script:list.Items.Count -gt 0) { $script:list.EnsureVisible($script:list.Items.Count - 1) }
    Update-Preview
    $hidden = $all.Count - $shown.Count
    $text = "영상 $($shown.Count)개를 찾았어요."
    if ($hidden -gt 0) { $text += " 일주일보다 오래된 $($hidden)개는 숨겼어요." }
    Set-Status $text
}

function Search-Phone {
    Set-Busy $true
    try {
        Set-Status '휴대폰을 찾고 있어요...'
        $cam = Find-PhoneCamera $script:shell
        if ($cam.Folders.Count -eq 0) {
            $script:videos = @(); Show-Videos
            if ($cam.Phone) {
                Set-Status "$($cam.Phone) 이(가) 잠겨 있어요. 휴대폰 잠금을 풀고 '파일 전송'을 허용한 뒤 [휴대폰에서 찾기]를 눌러 주세요."
            } else {
                Set-Status "휴대폰이 안 보여요. USB 케이블로 연결하고, 휴대폰 알림에서 '파일 전송'을 고른 뒤 [휴대폰에서 찾기]를 눌러 주세요."
            }
            return
        }
        $script:seen = 0
        $tick = { $script:seen++; if ($script:seen % 50 -eq 0) { Set-Status "휴대폰에서 영상을 찾고 있어요... ($($script:seen)개 확인)" } }
        $script:videos = @(foreach ($f in $cam.Folders) { Find-ShellVideos $f 2 $tick })
        Show-Videos
    } catch { Set-Status ('찾지 못했어요: ' + $_.Exception.Message) }
    finally { Set-Busy $false }
}

function Search-PcFolder {
    $dlg = New-Object Windows.Forms.FolderBrowserDialog
    $dlg.Description = '영상이 들어 있는 폴더를 골라 주세요 (예: 다운로드)'
    $down = Join-Path $env:USERPROFILE 'Downloads'
    if (Test-Path -LiteralPath $down) { $dlg.SelectedPath = $down }
    if ($dlg.ShowDialog($script:form) -ne 'OK') { return }
    $script:videos = @(Get-FolderVideos $dlg.SelectedPath)
    Show-Videos
}

function Set-Stage([string]$stage) {
    if ($script:list.SelectedItems.Count -eq 0) { Set-Status '먼저 목록에서 영상 줄을 눌러 파랗게 고른 뒤 눌러 주세요. (Shift 를 누르면 여러 줄)'; return }
    foreach ($row in $script:list.SelectedItems) {
        $row.Tag.Stage = $stage
        $row.SubItems[1].Text = $stage
        if ($stage) { $row.Checked = $true }
    }
    Update-Preview
}

function Start-Import {
    $picked = @(Get-CheckedVideos | Sort-Object Time)
    if (-not (Get-SafeName $script:siteBox.Text)) { Show-Message '현장 이름을 적어 주세요. 예: 벽선반'; [void]$script:siteBox.Focus(); return }
    if ($picked.Count -eq 0) { Show-Message '가져올 영상을 체크해 주세요.'; return }
    $done = 0; $failed = @(); $siteDir = ''
    Set-Busy $true
    try {
        [void][IO.Directory]::CreateDirectory($script:root)
        $total = [long]0
        foreach ($v in $picked) { if ($v.Size -gt 0 -and ($v.Kind -eq 'phone' -or [IO.Path]::GetPathRoot($v.Path) -ne [IO.Path]::GetPathRoot($script:root))) { $total += $v.Size } }
        try { $free = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($script:root))).AvailableFreeSpace } catch { $free = [long]::MaxValue }
        if ($total + 500MB -gt $free) {
            Show-Message "PC 에 빈 자리가 모자라요. 필요한 크기 $(Format-Size $total), 남은 자리 $(Format-Size $free).`n[저장 위치]에서 다른 드라이브를 골라 주세요."
            return
        }
        $site = Get-SiteFolderName $script:root $script:siteBox.Text $picked[0].Time
        $siteDir = New-SiteFolders $script:root $site
        $script:bar.Maximum = $picked.Count; $script:bar.Value = 0
        foreach ($v in $picked) {
            Set-Status "가져오는 중 $($done + $failed.Count + 1) / $($picked.Count):  $($v.Name)  (케이블을 빼지 마세요)"
            try {
                [void](Import-Video $script:shell $v $script:root $siteDir { [Windows.Forms.Application]::DoEvents() })
                if ($v.Kind -eq 'phone') { Add-Ledger $v }
                $v.State = 'ok'
                $done++
            } catch { $failed += "$($v.Name): $($_.Exception.Message)" }
            $script:bar.Value++
        }
        # PC 폴더에서 옮긴 것은 이제 그 자리에 없다
        $script:videos = @($script:videos | Where-Object { -not ($_.Kind -eq 'pc' -and $_.State -eq 'ok') })
        $script:siteBox.Text = $site
        Update-Sites
        Show-Videos
    } catch { $failed += $_.Exception.Message }
    finally { Set-Busy $false; $script:bar.Value = 0 }
    if ($failed.Count -gt 0) {
        Set-Status "$($done)개 가져왔고 $($failed.Count)개는 못 가져왔어요. 원래 영상은 그대로 있어요."
        Show-Message ("못 가져온 영상 $($failed.Count)개 (원래 영상은 그대로 있어요)`n`n" + (($failed | Select-Object -First 8) -join "`n"))
    } else { Set-Status "영상 $($done)개를 다 가져왔어요." }
    if ($done -gt 0 -and -not $script:NoOpen) { Start-Process explorer.exe -ArgumentList "`"$siteDir`"" }
}

function New-Control([string]$type, [string]$text, [int]$x, [int]$y, [int]$w, [int]$h, [string]$anchor = 'Top,Left') {
    $c = New-Object "Windows.Forms.$type"
    $c.Text = $text
    $c.SetBounds($x, $y, $w, $h)
    $c.Anchor = $anchor
    $script:form.Controls.Add($c)
    return $c
}

function New-MainForm {
    [Windows.Forms.Application]::EnableVisualStyles()
    $script:busy = $false; $script:filling = $false; $script:videos = @()
    $script:root = Get-VideoRoot
    $script:shell = New-Object -ComObject Shell.Application
    $script:form = New-Object Windows.Forms.Form
    $form.Text = '현장 영상 정리'
    $form.Font = New-Object Drawing.Font('Malgun Gothic', 15, [Drawing.FontStyle]::Regular, [Drawing.GraphicsUnit]::Pixel)
    $form.AutoScaleMode = 'None'
    $form.ClientSize = New-Object Drawing.Size(860, 640)
    $form.MinimumSize = New-Object Drawing.Size(780, 560)
    $form.StartPosition = 'CenterScreen'
    $form.BackColor = [Drawing.Color]::White
    $bold = New-Object Drawing.Font('Malgun Gothic', 15, [Drawing.FontStyle]::Bold, [Drawing.GraphicsUnit]::Pixel)

    $l = New-Control Label '1. 현장 이름' 20 20 120 28; $l.Font = $bold
    $script:siteBox = New-Control ComboBox '' 140 17 460 30 'Top,Left,Right'
    $hint = New-Control Label '새로 적거나, ▼ 에서 전에 만든 현장을 고르세요' 140 50 460 24; $hint.ForeColor = [Drawing.Color]::Gray
    $script:rootBtn = New-Control Button '저장 위치' 620 15 220 34 'Top,Right'

    $l = New-Control Label '2. 영상' 20 90 120 28; $l.Font = $bold
    $script:phoneBtn = New-Control Button '휴대폰에서 찾기' 140 84 170 36
    $script:pcBtn = New-Control Button 'PC 폴더에서 찾기' 318 84 170 36
    $script:oldBox = New-Control CheckBox '일주일 지난 영상도 보기' 620 90 220 28 'Top,Right'

    $script:list = New-Control ListView '' 20 130 820 290 'Top,Bottom,Left,Right'
    $list.View = 'Details'; $list.CheckBoxes = $true; $list.FullRowSelect = $true; $list.HideSelection = $false; $list.GridLines = $true
    foreach ($col in @(@('찍은 시각', 150), @('구분', 90), @('크기', 90), @('파일 이름', 340), @('', 110))) { [void]$list.Columns.Add($col[0], $col[1]) }

    $null = New-Control Label '고른 줄을:' 20 437 90 28 'Bottom,Left'
    $x = 115; $stageBtns = @()
    foreach ($s in ($script:Stages + '구분 없음')) {
        $b = New-Control Button $s $x 430 105 36 'Bottom,Left'
        $b.Tag = $(if ($s -eq '구분 없음') { '' } else { $s })
        $b.Add_Click({ Set-Stage $this.Tag })
        $stageBtns += $b; $x += 112
    }
    $hint2 = New-Control Label '안 골라도 돼요' 570 437 200 28 'Bottom,Left'; $hint2.ForeColor = [Drawing.Color]::Gray

    $script:preview = New-Control Label '' 20 480 820 26 'Bottom,Left,Right'; $preview.AutoEllipsis = $true
    $script:go = New-Control Button '' 20 510 820 52 'Bottom,Left,Right'
    $go.Font = New-Object Drawing.Font('Malgun Gothic', 19, [Drawing.FontStyle]::Bold, [Drawing.GraphicsUnit]::Pixel)
    $go.BackColor = [Drawing.Color]::FromArgb(28, 58, 110); $go.ForeColor = [Drawing.Color]::White; $go.FlatStyle = 'Flat'
    $script:bar = New-Control ProgressBar '' 20 570 820 8 'Bottom,Left,Right'
    $script:status = New-Control Label '' 20 584 820 48 'Bottom,Left,Right'

    $script:lockable = @($siteBox, $rootBtn, $phoneBtn, $pcBtn, $oldBox, $list, $go) + $stageBtns
    $phoneBtn.Add_Click({ Search-Phone })
    $pcBtn.Add_Click({ Search-PcFolder })
    $oldBox.Add_CheckedChanged({ Show-Videos })
    $siteBox.Add_TextChanged({ Update-Preview })
    $list.Add_ItemChecked({ if (-not $script:filling) { Update-Preview } })
    $go.Add_Click({ Start-Import })
    $rootBtn.Add_Click({
        $dlg = New-Object Windows.Forms.FolderBrowserDialog
        $dlg.Description = '현장 폴더들을 모아 둘 곳을 골라 주세요'
        if (Test-Path -LiteralPath $script:root) { $dlg.SelectedPath = $script:root }
        if ($dlg.ShowDialog($script:form) -eq 'OK') { $script:root = $dlg.SelectedPath; Set-VideoRoot $script:root; Update-Sites; Update-Preview }
    })
    $form.Add_FormClosing({ if ($script:busy) { $_.Cancel = $true; Set-Status '영상을 가져오는 중이에요. 끝난 뒤 닫아 주세요.' } })
    Update-Sites
    Update-Preview
}

if ($env:VIDEO_SORT_TEST) { return }
if ($Install) {
    try {
        [void](Install-Shortcut ([Environment]::GetFolderPath('Desktop')))
        [void][Windows.Forms.MessageBox]::Show("바탕화면에 '현장 영상 정리' 아이콘을 만들었어요.`n다음부터는 그 아이콘을 두 번 누르시면 돼요.", '현장 영상 정리')
    } catch { [void][Windows.Forms.MessageBox]::Show('바탕화면 아이콘을 못 만들었어요: ' + $_.Exception.Message, '현장 영상 정리') }
}
New-MainForm
$form.Add_Shown({ $form.Activate(); Search-Phone })
[void]$form.ShowDialog()
