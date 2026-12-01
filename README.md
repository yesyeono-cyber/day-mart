# DAY MART · 오늘을 담는 가게

맥북에서 습관을 상품으로 진열하고, 해낸 활동을 장바구니와 영수증에 담는 개인용 웹앱입니다. 날짜와 월간 결산은 한국 시간(Asia/Seoul)을 기준으로 합니다.

## 맥북에서 열기

Node.js 22 이상이 필요합니다. 이 폴더에서 `npm run dev`를 실행하고 터미널에 표시된 주소를 엽니다. 테스트와 배포 파일 검증은 각각 `npm test`, `npm run build`로 실행합니다.

## 사용 흐름

1. 상품 등록에서 상시 상품, 프로젝트, 오늘의 상품 중 하나를 정합니다. 상시 상품과 프로젝트는 시작일, 종료일, 반복 요일을 지정할 수 있습니다. 프로젝트는 다음 행동을 편집할 수 있습니다.
2. 별표를 눌러 오늘의 앞줄에 상품을 올립니다. 오늘의 상품은 지정한 날짜에 진열됩니다. 쉬는 상품은 창고에 보관하거나 오늘만 휴식으로 표시할 수 있습니다.
3. 활동을 마치면 상품을 열어 실적과 누적 시간을 적고, 10G 또는 30G로 담습니다. 같은 날의 상품 기록을 수정하면 영수증의 해당 줄이 갱신됩니다.
4. 계산대에서 일일 영수증을 보고 저널을 저장합니다. 월간 영수증에는 날짜별 활동, 골드, 활동 횟수와 실제 시간이 표시됩니다. 인쇄 및 PDF에는 영수증에 남기도록 따로 입력한 문장만 포함됩니다.
5. 설정에서 백업을 내려받고 복원할 수 있습니다. 복원 시 현재 기록을 교체합니다. 이전 버전의 암호화 백업을 복원하는 경우 당시 기록 암호가 필요합니다.

## GitHub와 Vercel 배포

1. 이 폴더의 내용을 비공개 GitHub 저장소 루트에 올립니다. 대상 저장소에 쓰기 권한이 필요합니다.
2. Vercel에서 이 저장소를 Import합니다. 대상 프로젝트에 Git 연결, 환경 변수 설정, Production 배포를 할 권한이 필요합니다. 저장소를 통째로 올렸다면 Root Directory는 기본값입니다. 배포 설정은 `vercel.json`에 들어 있습니다.
3. 배포 후 새 브라우저 창에서 비밀번호 없이 입장되는지 확인합니다. 기록은 브라우저마다 따로 저장됩니다.

배포 주소를 아는 사람은 자기 브라우저에서 앱을 열 수 있습니다. 활동과 저널은 해당 브라우저에 저장되며 서버로 전송되지 않습니다. 이 브라우저를 공유하는 사람은 그 안의 기록을 볼 수 있습니다. 자동 기기 동기화는 제공되지 않습니다.

브라우저 데이터 삭제, 주소 변경, 기기 변경 전에 설정에서 백업을 내려받으세요. 내려받은 백업 파일에는 저널을 포함한 기록이 들어 있습니다.

- [Vercel 프로젝트 및 Git 연결](https://vercel.com/docs/project-configuration/project-settings)

## 본인 전용 Google 로그인과 자동 동기화

Google Cloud에서 웹 애플리케이션 OAuth 클라이언트를 설정하세요. 승인된 리디렉션 URI는 `https://day-mart.vercel.app/api/sync?action=callback`입니다. Google Cloud에서 필요하면 본인 계정을 테스트 사용자로 추가하세요. Supabase SQL Editor에서 `setup/sync.sql`을 실행하세요.

Vercel Production 환경 변수에는 아래 값을 직접 넣고, 값은 Git이나 채팅에 공유하지 마세요.

| 변수 | 값 |
|---|---|
| `GOOGLE_CLIENT_ID` | Google 웹 OAuth 클라이언트 ID |
| `GOOGLE_CLIENT_SECRET` | Google 웹 OAuth 클라이언트 시크릿 |
| `DAY_MART_OWNER_EMAIL` | 접속을 허용할 Google 계정 하나 |
| `DAY_MART_SESSION_SECRET` | 32자 이상의 무작위 세션 서명용 문자열 |
| `SUPABASE_URL` | Supabase 프로젝트 URL |
| `SUPABASE_SERVER_KEY` | Supabase의 서버 전용 secret 또는 service_role 키 |

서버 설정을 모두 적용한 뒤 재배포하면 Google 로그인 모드가 활성화됩니다. 날짜, 활동 시간, 저널 등은 등록한 Google 계정의 Supabase 데이터로 저장됩니다. 기술 검증은 별도 테스트 프로젝트 또는 기록이 비어 있는 환경에서 먼저 진행하세요.

처음에는 **기존 상품과 기록이 들어 있는 브라우저에서 먼저** 로그인하세요. 그 계정의 온라인 기록이 아직 없으면 브라우저 기록을 한 번 올립니다. 두 번째 기기에서 같은 계정으로 로그인하면 온라인 기록을 불러옵니다. 온라인 기록이 이미 있는 경우에는 브라우저별 예전 기록을 자동으로 합치지 않습니다. 두 기기에서 동시에 저장하면 먼저 저장된 버전을 기준으로 다시 입력하도록 안내합니다.

- [Google OpenID Connect 설정](https://developers.google.com/identity/openid-connect/openid-connect)
- [Supabase 데이터 보안](https://supabase.com/docs/guides/database/secure-data)
