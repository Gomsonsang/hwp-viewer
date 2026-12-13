# HWP Viewer v0.9 Preview
무료·오프라인 PWA 소스 프로젝트. 실제 아이패드 검증 전의 프로토타입입니다. 한컴오피스 원본과 동일한 뷰어가 아닙니다.

## 설치 (Windows → iPad)
1. 무료 GitHub 계정으로 공개 저장소(예: hwp-viewer)를 만듭니다. 개인 심사 문서는 절대 업로드하지 마세요. 공개되는 것은 앱 소스뿐입니다.
2. 압축을 풀고 index.html, engine.js, app.js, style.css, sw.js, manifest.webmanifest, icon-192.png, icon-512.png 파일을 저장소 최상위에 업로드합니다.
3. Settings → Pages → Build and deployment → Deploy from a branch → main / (root) → Save. 표시되는 HTTPS 주소를 확인합니다.
4. 아이패드 Safari에서 주소 열기 → 공유 → 홈 화면에 추가. 홈 화면에서 앱을 실행하고 '오프라인 준비 완료' 확인.
5. 테스트 문서를 먼저 아이패드 파일 앱의 '나의 iPad'에 저장합니다. 비행기 모드에서 앱을 완전히 닫고 다시 실행한 다음 파일 열기로 확인합니다. iCloud 또는 NAS 파일은 미리 로컬에 저장해야 오프라인에서 열립니다.
6. PDF 출력 → 전체 또는 1,3-5 입력 → 인쇄 미리보기에서 공유/파일에 저장. iPadOS 버전에 따라 메뉴가 다르며 실제 기기 검증이 필요합니다.

## Windows 로컬 테스트
Python 3이 설치된 경우 프로젝트 폴더에서 `python -m http.server 8000` 실행 후 Edge에서 http://localhost:8000 열기. 인터넷 호스팅 없이 PC 테스트 가능. iPad에서 PC의 일반 HTTP 주소를 열면 서비스 워커가 동작하지 않을 수 있습니다.

## 구현 범위
- HWPX ZIP/XML 분석, 문단, 기본 크기/색/강조/정렬, 셀 병합, 일반 내장 래스터 그림, 명시적 쪽 나눔 및 근사 페이지 배치.
- HWP 5.0 OLE 및 압축 본문 텍스트 분석. HWP 표·그림·문자 서식 미재현. 암호/배포용 파일, HWP 3.x 미지원.
- 확대/축소, 페이지 탐색 목록(텍스트 미리보기), 검색(개별 텍스트 노드 기준), 텍스트 선택, 최근 파일명(파일 자체는 저장하지 않음), 인쇄 기반 PDF 출력 및 재구성 페이지 선택.
- 외부 API·CDN 없음. 문서 파일은 업로드하지 않음. 앱 코드만 최초 HTTPS 접속에서 다운로드. 웹 저장공간 삭제 또는 OS 회수 시 재설치 필요. Safari raw DEFLATE 지원 필요.
- 인쇄는 A4 기준으로 다시 배치되므로 원본 페이지와 일치하지 않으며 길거나 가로인 문서는 추가 페이지가 생길 수 있음. 직접 PDF 파일 생성 엔진은 없음.

## 검증
`node tests/test_engine.cjs`: 합성 HWP의 압축 텍스트 및 합성 HWPX ZIP 압축 해제 통과. `node --check` JS 구문 검사 통과. 브라우저 테스트는 실행 환경의 localhost 차단(ERR_BLOCKED_BY_ADMINISTRATOR)으로 미완료. 실제 HWP/HWPX, Safari/iPad, 오프라인 캐시, PDF 출력 검증 미완료. tests 파일은 실제 한컴 작성 문서가 아닌 최소 합성 데이터이며 배포에 포함할 필요 없음.

## 업데이트
앱 파일 교체 후 sw.js 및 app.js의 캐시 이름을 같은 새 버전으로 변경하고 온라인에서 다시 열기. 문서 원본/최근 파일명은 공개 저장소에 넣지 마세요.
