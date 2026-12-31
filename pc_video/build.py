"""video_sort.ps1 을 두 번 누르면 설치되는 .bat 하나로 묶어 zip 을 만든다: python3 build.py 나갈폴더"""
import pathlib, sys, zipfile
here = pathlib.Path(__file__).parent
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
ps = (here / 'video_sort.ps1').read_text(encoding='utf-8')
# bat 앞부분은 영문만(한글은 cmd 가 깨뜨림). 표시줄 뒤를 잘라 UTF-8 BOM 으로 저장해야 PowerShell 5.1 이 한글을 읽는다.
head = r'''@echo off
set "VSELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:VSELF,[Text.Encoding]::UTF8); $m='#'+'==PS=='; $d=Join-Path $env:USERPROFILE 'VideoSorter'; [void][IO.Directory]::CreateDirectory($d); [IO.File]::WriteAllText((Join-Path $d 'video_sort.ps1'), $t.Substring($t.IndexOf($m)+$m.Length+2), (New-Object Text.UTF8Encoding $true))"
if errorlevel 1 (pause & exit /b 1)
if defined VIDEO_SORT_TEST exit /b 0
start "" /min powershell -NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File "%USERPROFILE%\VideoSorter\video_sort.ps1" -Install
exit /b 0
#==PS==
'''
bat = (head + ps).replace('\r\n', '\n').replace('\n', '\r\n').encode('utf-8')
(out / 'install.bat').write_bytes(bat)
with zipfile.ZipFile(out / 'video_sort.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('현장영상정리_설치.bat', bat)
print('ok', len(bat))
