# 사이트가 안 열릴 때: 강의 자료 꺼내기 + 내 컴퓨터에서 켜기

> 2026-12-13 기록. Vercel 무료 한도 초과로 `https://lecturelens-blush.vercel.app`이
> `402 Payment required / DEPLOYMENT_DISABLED`로 막힌 상태였다.

## 핵심 사실

- 강의 자료(자막, 사진, 폴더, 미처리 음성)는 **Vercel 서버가 아니라 내 브라우저 안(IndexedDB)** 에 저장된다.
- 브라우저 저장소는 **주소(도메인)별로 따로** 있다. 평소 쓰던 주소에서 꺼내서, 새 주소(내 컴퓨터, 새 사이트)로 옮겨야 한다.
- **브라우저의 사이트 데이터나 쿠키를 지우지 말 것.** 지우면 자료도 사라진다.

## 1단계: 자료 꺼내기 (사이트가 막혀 있어도 가능)

1. 평소 쓰던 **같은 PC, 같은 브라우저**에서 `https://lecturelens-blush.vercel.app`을 연다. 에러 화면이 나와도 괜찮다.
   다른 주소를 썼다면 그 주소를 연다. 주소가 한 글자라도 다르면 자료가 보이지 않는다.
2. **F12** → **Console** 탭.
3. 크롬이 붙여넣기를 막으면 `allow pasting`을 입력하고 Enter.
4. [`rescue/lecturelens-rescue.js`](rescue/lecturelens-rescue.js) 내용을 전부 복사해 붙여넣고 Enter.
5. 다운로드 2개를 받는다. "여러 파일 다운로드"를 물으면 허용.
   - `LectureLens-backup-날짜.zip`: 앱의 「설정 → 백업 ZIP 가져오기」로 복원하는 전체 백업. **재압축하지 말 것.**
   - `LectureLens-readable-날짜.zip`: 바로 열어 보는 자료. 강의별 `자막.txt`, `자막.srt`, `노트.md`, `사진/`이 들어 있다.

이 스크립트는 읽기만 한다. 아무것도 지우거나 바꾸지 않고, 어디로도 전송하지 않는다.

## 2단계: 내 컴퓨터에서 LectureLens 켜기

준비물: [Node.js 24](https://nodejs.org/)와 [Git](https://git-scm.com/).

```bash
git clone https://github.com/korean222-alt/rhkwp.git
cd rhkwp
git checkout claude/zen-knuth-ipukqy   # main에 합쳐졌으면 생략
npx --yes pnpm@11.25.0 install --frozen-lockfile
npx --yes pnpm@11.25.0 run build
node scripts/serve-production.mjs
```

브라우저에서 **http://127.0.0.1:5175** 를 연다. 끌 때는 터미널에서 `Ctrl + C`.
다음부터는 `rhkwp` 폴더에서 `node scripts/serve-production.mjs`만 실행하면 된다.

- 처음 켜면 자료가 비어 있다. 주소가 새로 바뀌었기 때문이다.
  **설정 → 백업 ZIP 가져오기**에서 1단계의 `LectureLens-backup-날짜.zip`을 선택하고 「선택한 백업 복원」을 누른다.
- 자료는 이제 `127.0.0.1:5175` 주소의 브라우저 저장소에 저장된다.
  항상 **같은 주소(127.0.0.1:5175)와 같은 브라우저**로 열어야 한다. `localhost:5175`는 다른 주소로 취급된다.
- 음성 인식 모델을 처음 쓸 때는 인터넷으로 모델을 내려받는다.

## 사이트를 다시 인터넷에 열려면

- **Vercel Pro (월 $20)**: 결제하면 같은 주소로 바로 살아나고, 자료를 옮길 필요도 없다.
- **사용량 초기화 대기**: 30일 주기가 지나면 무료로 다시 열린다.
- **Cloudflare Pages로 이전 (무료)**: [`CLOUDFLARE_DEPLOY.md`](CLOUDFLARE_DEPLOY.md) 참고. 새 주소가 되므로 백업 ZIP을 가져오기 해야 한다.
  광고가 붙은 사이트는 Vercel 무료 플랜의 비상업 조건에 맞지 않는다.

## Claude에게 다시 물어볼 때

컴퓨터에서 Claude Code를 켜고 이 저장소 폴더에서 이렇게 말하면 된다.

> RESCUE.md 읽고 이어서 도와줘. (지금 상황: 예: 2단계에서 막혔어 / Cloudflare로 옮기고 싶어)
