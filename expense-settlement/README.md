# 회식·여행 경비 정산 — 온라인판 (ver1.07)

GitHub에 올리고 Vercel로 배포하며, 데이터는 Supabase에 저장하는 버전입니다.
오프라인 단일 HTML판(ver1.06)의 기능은 그대로 두고 다음 기능을 더했습니다.

- **이메일·비밀번호 로그인**: 내 계정의 정산이 PC·휴대폰에서 똑같이 보입니다(자동 동기화).
- **자동 저장**: 화면 위쪽에 `저장 중… / 저장됨 / 저장 실패 · 재시도 중`이 표시됩니다. 인터넷이 끊겨도 입력한 내용은 이 기기에 남아 있다가, 연결되면 자동으로 저장됩니다.
- **공유 링크(읽기 전용)**: 받은 사람은 로그인 없이 지출 내역, 정산 결과, 영수증 사진을 볼 수 있습니다. 수정은 할 수 없습니다.
- **영수증 사진**: 지출마다 여러 장 올릴 수 있습니다. 사진은 올리기 전에 자동으로 줄입니다(긴 변 1600px). 지출이나 프로젝트를 지우면 사진 파일도 함께 지워집니다.

made by yoonsungho

---

## 저장소 파일 구성

| 파일 | 역할 |
|---|---|
| `index.html` | 앱 본체 (화면·계산·저장 모두 포함) |
| `config.js` | Supabase 주소와 공개 키 (**직접 입력**) |
| `supabase/schema.sql` | Supabase에 한 번 실행할 SQL (표, 보안 규칙, 공유 함수, 사진 저장소) |
| `vercel.json` | Vercel 배포 설정 (캐시, 보안 헤더) |

빌드 과정은 없습니다. 파일을 그대로 올리면 됩니다.

---

## 설치 순서 (처음 한 번, 약 15분)

### 1단계. Supabase에 표 만들기
1. [supabase.com](https://supabase.com)에서 **기존 프로젝트**(학교일정·습관 나침반에 쓰는 프로젝트)를 엽니다.
2. 왼쪽 메뉴에서 **SQL Editor**를 누르고 **New query**를 엽니다.
3. `supabase/schema.sql`의 내용을 **전부** 붙여 넣고 **Run**을 누릅니다.
   - `Success. No rows returned`가 나오면 성공입니다.
   - 다른 앱의 표는 건드리지 않습니다. 새로 생기는 것은 `expense_` 로 시작하는 표와 함수, 그리고 `expense-receipts` 사진 저장소뿐입니다.
   - 여러 번 실행해도 괜찮습니다.
4. 왼쪽 **Storage** 메뉴에 `expense-receipts` 버킷이 생겼는지 확인합니다. 비공개(Private)가 맞습니다.

### 2단계. GitHub에 올리기
1. GitHub에서 **New repository**를 누릅니다. 이름은 예: `expense-settlement`, Private도 괜찮습니다.
2. 저장소 화면에서 **uploading an existing file**을 누르고, 이 폴더의 파일을 모두 끌어다 놓은 뒤 **Commit changes**를 누릅니다.
   - `supabase` 폴더도 폴더째 끌어다 놓으면 됩니다.

### 3단계. config.js에 Supabase 정보 넣기
1. Supabase 프로젝트의 **Project Settings**(톱니바퀴)에서 **API**(또는 **API Keys**)로 들어갑니다.
2. 다음 두 값을 복사합니다.
   - **Project URL**: `https://xxxx.supabase.co`
   - **anon public** 키, 또는 새 형식의 **Publishable key**(`sb_publishable_...`)
3. GitHub의 `config.js`를 열고 ✏️(연필)을 눌러 두 값을 바꾼 뒤 **Commit changes**를 누릅니다.
   ```js
   window.EXPENSE_CONFIG = {
     SUPABASE_URL: 'https://xxxx.supabase.co',
     SUPABASE_ANON_KEY: '복사한 anon 또는 publishable 키'
   };
   ```
   > ⚠ **service_role** 또는 **secret** 키는 절대 넣지 마세요. anon/publishable 키는 웹페이지에 공개되어도 괜찮은 키이고, 데이터는 1단계의 보안 규칙(RLS)이 지킵니다.
   > 학교일정 앱에서 이미 쓰는 값과 같은 값입니다.

### 4단계. Vercel로 배포하기
1. [vercel.com](https://vercel.com)에 GitHub 계정으로 로그인합니다.
2. **Add New… → Project**에서 2단계의 저장소를 **Import**합니다.
3. **Framework Preset**은 `Other`로 두고, Build/Output 설정은 비워 둔 채 **Deploy**를 누릅니다.
4. 배포가 끝나면 주소가 나옵니다. 예: `https://expense-settlement.vercel.app`

### 5단계. Supabase 로그인 주소 등록 (중요)
회원가입 확인 메일과 비밀번호 재설정 메일의 링크가 내 사이트로 돌아오게 하는 설정입니다.

1. Supabase에서 **Authentication → URL Configuration**으로 들어갑니다.
2. **Redirect URLs**에 4단계 주소를 추가합니다. 예: `https://expense-settlement.vercel.app/**`
3. **Site URL**은 바꾸지 마세요.
   - 학교일정 앱 등 다른 앱이 쓰는 값이라 그대로 둡니다.
   - Redirect URLs에 추가만 하면 됩니다.
4. 가입 확인 메일을 생략하고 싶을 때(혼자 쓰는 경우):
   - **Authentication → Sign In / Providers → Email**에서 **Confirm email**을 끕니다.
   - 같은 프로젝트를 쓰는 다른 앱에도 똑같이 적용된다는 점을 알아 두세요.

이제 Vercel 주소로 들어가 **회원가입**한 뒤 쓰면 됩니다.

---

## 사용 방법

- **오프라인판 데이터 옮기기**
  1. 오프라인 HTML판에서 `프로젝트 ▾ → 백업 저장`을 누릅니다.
  2. 온라인판에서 `프로젝트 ▾ → 백업 불러오기 → 추가로 합치기`를 누릅니다.
  3. 영수증 사진은 백업 파일에 들어가지 않으므로, 필요하면 다시 올립니다.
- **공유하기**
  1. `프로젝트 ▾ → 공유 링크 만들기·복사`를 누르고, 복사된 링크를 단톡방에 붙여 넣습니다.
  2. 공유를 끝내려면 `프로젝트 ▾ → 공유 중지`를 누릅니다. 이미 보낸 링크도 바로 막힙니다.
  3. 공유 화면에는 공유 시점이 아니라 **지금의 최신 내용**이 보입니다.
- **영수증 사진**
  1. 지출 입력칸의 `📷 사진 추가`를 누릅니다. 휴대폰에서는 카메라나 앨범을 고를 수 있습니다.
  2. `지출 추가` 또는 `수정 저장`을 눌러야 사진이 그 지출에 붙습니다. 저장하지 않고 취소하면 올렸던 사진은 자동으로 지워집니다.
- **업데이트**: GitHub에서 파일을 바꾸고 Commit하면, Vercel이 1분 안팎으로 자동 재배포합니다.

---

## 알아 둘 점

- **학교 내부망**은 Supabase 접속이 막혀 있을 수 있습니다. 이때는 "서버에 연결할 수 없습니다"가 뜨므로, 휴대폰 데이터나 다른 망을 쓰세요.
- **Supabase 무료 요금제**
  - 한동안 사용이 없으면 프로젝트가 일시 중지될 수 있습니다. 대시보드에서 다시 켜면 됩니다.
  - 데이터베이스와 사진 저장 용량에 한도가 있습니다. 사진은 자동으로 줄여 올리므로 보통은 넉넉합니다.
- **같은 계정을 두 기기에서 동시에 고치면** 나중에 저장된 쪽이 남습니다. 다른 기기에서 바뀐 내용은 앱 화면으로 돌아올 때 자동으로 불러옵니다.
- **공유 링크를 가진 사람은 누구나** 그 프로젝트의 내용과 영수증을 볼 수 있습니다. 필요할 때만 공유하고, 다 쓴 뒤에는 공유를 중지하세요.

## 변경 이력
- **ver1.07 온라인**: GitHub·Vercel·Supabase 버전 첫 배포. 로그인, 서버 저장·동기화, 공유 링크, 영수증 사진.
- ver1.06 이전: 오프라인 단일 HTML판. 앱 안의 `변경 이력`에서 볼 수 있습니다.
