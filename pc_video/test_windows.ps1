# 윈도우: python build.py out 한 뒤 powershell -STA -File test_windows.ps1 -Shot 화면.png
# -FakeShell: 휴대폰·탐색기 자리에 가짜를 끼운다 (wine 은 Shell 복사가 없다). -Ps1: 설치 bat 대신 이미 풀어 둔 프로그램
param([string]$Shot, [switch]$FakeShell, [string]$Ps1)
$ErrorActionPreference = 'Stop'
$env:VIDEO_SORT_TEST = '1'
$work = Join-Path $env:TEMP ('vs' + [guid]::NewGuid().ToString('N'))
$env:USERPROFILE = Join-Path $work '사용자'
[void][IO.Directory]::CreateDirectory($env:USERPROFILE)
function Check($name, $ok) { if (-not $ok) { throw "FAIL $name" }; Write-Host "ok   $name" }

# 설치 bat 이 한글이 깨지지 않게 프로그램을 풀어 놓는지
if (-not $Ps1) {
    & cmd /c "`"$PSScriptRoot\out\install.bat`""
    Check '설치 bat' ($LASTEXITCODE -eq 0)
    $Ps1 = Join-Path $env:USERPROFILE 'VideoSorter\video_sort.ps1'
}
[void][IO.Directory]::CreateDirectory((Join-Path $env:USERPROFILE 'VideoSorter'))
. $Ps1
Check '한글 안 깨짐' ($script:Stages[1] -eq '작업중')
$desk = Join-Path $work 'desk'; [void][IO.Directory]::CreateDirectory($desk)
Check '바탕화면 아이콘' (Test-Path -LiteralPath (Install-Shortcut $desk))

# 가짜 휴대폰: 진짜 윈도우 Shell 로 읽는 DCIM/Camera
$cam = Join-Path $work 'phone\DCIM\Camera'; [void][IO.Directory]::CreateDirectory($cam)
$day = (Get-Date).Date
function Fake($dir, $time, $mb) { $p = Join-Path $dir ($time.ToString('yyyyMMdd_HHmmss') + '.mp4'); $b = New-Object byte[] ($mb * 1MB); (New-Object Random).NextBytes($b); [IO.File]::WriteAllBytes($p, $b); $p }
$a = Fake $cam $day.AddDays(-20) 1
$b1 = Fake $cam $day.AddDays(-2).AddHours(9) 1
$c1 = Fake $cam $day.AddHours(8) 3
$d1 = Fake $cam $day.AddHours(10) 40
$e1 = Fake $cam $day.AddHours(15) 2
[IO.File]::WriteAllText((Join-Path $cam '20270101_080000.jpg'), 'x')
$hash = (Get-FileHash $d1).Hash

New-MainForm
$script:NoOpen = $true
$script:root = Join-Path $work '현장영상'
if ($FakeShell) {
    function Fake-Item($f) {
        $o = [pscustomobject]@{ Name = $f.Name; IsFolder = [bool]$f.PSIsContainer; Size = $(if ($f.PSIsContainer) { 0 } else { $f.Length }); Full = $f.FullName; GetFolder = $null }
        $o | Add-Member ScriptMethod ExtendedProperty { param($p) if ($p -eq 'System.Size') { $this.Size } elseif ($p -eq 'System.FileName') { $this.Name } }
        if ($o.IsFolder) { $o.GetFolder = Fake-Folder $o.Full }
        return $o
    }
    function Fake-Folder($path) {
        $o = [pscustomobject]@{ Full = $path }
        $o | Add-Member ScriptMethod Items { foreach ($f in Get-ChildItem -LiteralPath $this.Full) { Fake-Item $f } }
        $o | Add-Member ScriptMethod ParseName { param($n) Fake-Item (Get-Item -LiteralPath (Join-Path $this.Full $n)) }
        # 진짜 휴대폰처럼 바로 돌아오고, 파일은 나중에 10MB 씩 커진다
        $o | Add-Member ScriptMethod CopyHere { param($item, $flags)
            $t = New-Object Windows.Forms.Timer; $t.Interval = 50
            $t.Tag = @{ From = [IO.File]::OpenRead($item.Full); To = [IO.File]::Create((Join-Path $this.Full $item.Name)) }
            $t.Add_Tick({ $b = New-Object byte[] 10MB; $n = $this.Tag.From.Read($b, 0, $b.Length)
                if ($n -gt 0) { $this.Tag.To.Write($b, 0, $n); $this.Tag.To.Flush() } else { $this.Stop(); $this.Tag.From.Close(); $this.Tag.To.Close() } })
            $t.Start() }
        return $o
    }
    $script:shell = [pscustomobject]@{}
    $script:shell | Add-Member ScriptMethod NameSpace { param($p) Fake-Folder $p }
}
$shellFolder = $script:shell.NameSpace((Join-Path $work 'phone\DCIM'))
function Find-PhoneCamera($shell) { return @{ Phone = '갤럭시'; Folders = @($shellFolder) } }
$script:messages = @()
function Show-Message([string]$text) { $script:messages += $text }

$form.Show()
Search-Phone
Check '사진은 빼고 영상 5개' ($script:videos.Count -eq 5)
Check '크기를 읽음' ($script:videos[3].Size -eq 40MB -or ($script:videos | Where-Object { $_.Size -eq 40MB }))
Check '오래된 것은 숨김' ($list.Items.Count -eq 4)
Check '마지막 촬영날만 체크' (@(Get-CheckedVideos).Count -eq 3)
Start-Import
Check '현장 이름 없으면 멈춤' ($script:messages.Count -eq 1 -and -not (Test-Path -LiteralPath $script:root))
$siteBox.Text = '벽선반: 안방/뒷판'
$list.Items[1].Selected = $true; Set-Stage '전'; $list.Items[1].Selected = $false
$list.Items[3].Selected = $true; Set-Stage '후'
$form.Refresh(); [Windows.Forms.Application]::DoEvents()
if ($Shot) { $bmp = New-Object Drawing.Bitmap $form.Width, $form.Height; $form.DrawToBitmap($bmp, (New-Object Drawing.Rectangle 0, 0, $form.Width, $form.Height)); $bmp.Save($Shot) }
Start-Import
$script:messages | Select-Object -Skip 1 | Write-Host
$site = Join-Path $script:root ('{0:yyyy-MM-dd}_벽선반 안방 뒷판' -f $day)
Check '전/후 폴더에 들어감' ((Test-Path -LiteralPath (Join-Path $site "전\$(Split-Path $c1 -Leaf)")) -and (Test-Path -LiteralPath (Join-Path $site "후\$(Split-Path $e1 -Leaf)")))
Check '작업중 폴더도 생김' (Test-Path -LiteralPath (Join-Path $site '작업중'))
Check '내용이 똑같음' ((Get-FileHash -LiteralPath (Join-Path $site (Split-Path $d1 -Leaf))).Hash -eq $hash)
Check '휴대폰 원본 그대로' (@(Get-ChildItem $cam).Count -eq 6)
Check '임시 폴더 치움' (-not (Test-Path -LiteralPath (Join-Path $script:root '_받는중')))
Check '가져온 것은 다시 체크 안 됨' (@(Get-CheckedVideos | Where-Object { $_.Time -ge $day }).Count -eq 0)

# 이튿날 같은 현장에 더 넣기 + PC 폴더에서 옮기기 + 같은 이름
$down = Join-Path $work 'down'; [void][IO.Directory]::CreateDirectory($down)
$f1 = Fake $down $day.AddHours(10) 1
$script:videos = @(Get-FolderVideos $down); Show-Videos
foreach ($r in $list.Items) { $r.Checked = $true }
Start-Import
Check 'PC 폴더 것은 옮겨짐' (-not (Test-Path -LiteralPath $f1))
Check '같은 이름은 덮어쓰지 않음' ((Test-Path -LiteralPath (Join-Path $site ([IO.Path]::GetFileNameWithoutExtension($d1) + '_2.mp4'))) -and (Get-FileHash -LiteralPath (Join-Path $site (Split-Path $d1 -Leaf))).Hash -eq $hash)
Check '같은 현장 폴더 하나' (@(Get-ChildItem -LiteralPath $script:root -Directory).Count -eq 1)

# 받다가 끊김: 크기가 모자라면 실패로 보고 반쪽 파일을 남기지 않는다
$v = New-Video 'cut.mp4' $day 9999999 'phone' ($script:shell.NameSpace($cam).ParseName((Split-Path $b1 -Leaf))) ''
$threw = $false
try { [void](Import-Video $script:shell $v $script:root $site { [Windows.Forms.Application]::DoEvents() } 2) } catch { $threw = $true }
Check '덜 받으면 실패' ($threw -and -not (Test-Path -LiteralPath (Join-Path $site 'cut.mp4')))
$form.Close()

# 진짜 휴대폰 찾기 함수가 휴대폰 없는 PC 에서 오류 없이 끝나는지
. $Ps1
if (-not $FakeShell) { Check '휴대폰 없음' ((Find-PhoneCamera (New-Object -ComObject Shell.Application)).Folders.Count -eq 0) }
Write-Host 'ALL OK'
exit 0
