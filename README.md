# HWP Viewer v0.10 - RHWP integration preview
한컴 공식 문서 공개 규격을 참고해 개발된 독립 프로젝트 RHWP의 렌더러를 이용합니다. 한컴의 내부 엔진을 포함하지 않습니다.

## Windows 준비
1. https://nodejs.org/ 에서 무료 Node.js LTS 설치.
2. Prepare.cmd 실행. 인터넷 연결 필요. npm에서 @rhwp/core를 설치하고 JS/WASM 및 라이선스 파일을 UPLOAD/vendor에 복사합니다.
3. READY 메시지와 UPLOAD 폴더가 나타나면 그 내부 파일 및 vendor 폴더만 기존 GitHub 저장소 최상위에 업로드합니다. _build 또는 원본 심사자료는 올리지 마세요.
4. Pages 배포 성공 확인 후 기존 앱 삭제, Safari 사이트 데이터 해당 도메인만 삭제, 온라인으로 접속 후 홈 화면 추가. 홈 화면 앱에서 오프라인 확인 버튼을 눌러 9개 캐시 항목 및 엔진 준비 확인. 비행기 모드에서 재실행 후 실제 문서를 열어보세요.
5. 진단 복사 버튼으로 오류 내용을 전달할 수 있습니다. 문서 본문은 진단에 의도적으로 포함하지 않으나 오류 메시지에 포함될 수 있는 정보는 공유 전 확인하세요.

## 제한
이 배포 준비용 소스는 실제 RHWP npm 파일을 이 환경에서 다운로드할 수 없어 엔진 연동 및 실기기 테스트를 수행하지 못했습니다. 패키지 구조는 공개 문서의 rhwp.js / rhwp_bg.wasm 기준입니다. 시스템 대체 글꼴을 사용하며 원본 페이지 재현은 보장하지 않습니다. PDF 출력은 브라우저 인쇄 기능에 의존합니다. 오프라인 저장은 OS 저장 공간 정책에 따라 제거될 수 있습니다. 네트워크로 문서를 보내는 기능은 작성하지 않았습니다. RHWP 라이선스 및 고지는 설치한 패키지에서 함께 복사합니다.

Upstream: https://github.com/edwardkim/rhwp ; https://github.com/edwardkim/rhwp/blob/main/npm/README.md
