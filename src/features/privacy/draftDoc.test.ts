import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CURRENT_CONSENT_VERSION } from "@/domain/consent";
import { AI_CONSENT_VERSION } from "@/features/chat/aiConsent";
import { AI_CONSENT_TEXT } from "@/features/chat/AiConsentCard";
import { AI_CONSENT_ITEMS, AI_TRANSFER_NOTICE, REQUIRED_CONSENTS, SERVER_CONSENT_TEXT } from "@/features/onboarding/consentText";
import { policyFor } from "./policy";
import { WEB_POLICY_CHANGES, WEB_POLICY_EFFECTIVE_DATE, webPolicySections } from "./webPolicyText";

// CPO·법률 검토 문서(docs/dev/privacy/CONSENT_AND_POLICY_DRAFT.md)가 코드의 문구를 빠짐없이 담고 있는가.
// 코드가 원본이다 — 문구를 바꾸면 이 테스트가 실패하므로 검토 문서도 같이 고친다(검토받지 않은 문구가 나가지 않게).
// CI에서는 건너뛴다: 검토 문서(md)는 소유자 컴퓨터에만 최신본을 두고 커밋·푸시하지 않는다(2026-09-30 결정). 저장소의 사본은
// 옛 판이라 CI에서는 문구를 고칠 때마다 실패한다 — 이 대조는 최신 문서가 있는 소유자 컴퓨터에서 돌린다.
// 문서가 없는 복제본(docs/는 저장소에 없다 — 새로 받은 개발자 컴퓨터)에서도 건너뛴다. 전에는 모듈을 읽을 때 파일이 없어 실패했다.
const DOC_PATH = fileURLToPath(new URL("../../../docs/dev/privacy/CONSENT_AND_POLICY_DRAFT.md", import.meta.url));
const SKIP = !!process.env.CI || !existsSync(DOC_PATH);
const DOC = SKIP ? "" : readFileSync(DOC_PATH, "utf8");

describe.skipIf(SKIP)("검토 문서가 코드 문구와 같다", () => {
  it("동의 판", () => {
    expect(DOC).toContain(CURRENT_CONSENT_VERSION);
  });

  it("온보딩 동의 단계 — 머리·시범 안내·안내·버튼·필수 셋·AI 국외 이전 안내", () => {
    const texts = [
      SERVER_CONSENT_TEXT.subtitle,
      SERVER_CONSENT_TEXT.trialNote,
      ...SERVER_CONSENT_TEXT.lines,
      SERVER_CONSENT_TEXT.reconsentNote,
      SERVER_CONSENT_TEXT.reconsentButton,
      SERVER_CONSENT_TEXT.decline,
      ...[...REQUIRED_CONSENTS, AI_TRANSFER_NOTICE].flatMap((c) => [c.title, c.summary, ...c.details.flatMap((d) => [d.term, d.text])]),
    ];
    for (const t of texts) expect(DOC, t).toContain(t);
    // 뱃지 표시 줄(필수 / 안내 / 자세히)
    expect(DOC).toContain(`${SERVER_CONSENT_TEXT.requiredBadge} / ${SERVER_CONSENT_TEXT.noticeBadge} / ${SERVER_CONSENT_TEXT.more}`);
  });

  it("강조(중요한 내용) 줄이 문서 표에서도 ● — 코드의 emphasis와 같다, 강조한 요약은 문서에도 '강조'로", () => {
    for (const c of [...REQUIRED_CONSENTS, AI_TRANSFER_NOTICE]) {
      for (const d of c.details) {
        if (d.emphasis === true) expect(DOC, `${c.title} ${d.term}`).toContain(`| ${d.term} | ${d.text} | ● |`);
      }
      const summaryLine = c.summaryEmphasis === true ? `- **요약(늘 보임 · 강조)**: ${c.summary}` : `- **요약(늘 보임)**: ${c.summary}`;
      expect(DOC, `${c.title} 요약`).toContain(summaryLine);
    }
  });

  it("AI 답변 동의 카드 — 판·제목·첫 문장·두 동의의 요약과 전문, 강조 줄은 ●", () => {
    for (const t of [AI_CONSENT_VERSION, AI_CONSENT_TEXT.title, AI_CONSENT_TEXT.lead, AI_CONSENT_TEXT.decline]) expect(DOC, t).toContain(t);
    for (const c of AI_CONSENT_ITEMS) {
      expect(DOC, c.title).toContain(c.title);
      expect(DOC, `${c.title} 요약`).toContain(`- **요약(늘 보임 · 강조)**: ${c.summary}`);
      for (const d of c.details) {
        expect(DOC, `${c.title} ${d.term}`).toContain(d.emphasis === true ? `| ${d.term} | ${d.text} | ● |` : `| ${d.term} | ${d.text} | |`);
      }
    }
  });

  it("웹 처리방침 초안 — 모든 절의 모든 줄(Turnstile·매일 리마인더를 쓰는 빌드 — 하나만·둘 다 — 와 유튜브 추천 영상이 있는 빌드 포함)", () => {
    // 새 판이 본문이 되는 날로 본다 — 그 전의 본문(2026-11-06 판)과 지난 판은 저장소 기록에서 꺼낸 고정본(editions.ts)이라 검토 대상이 아니다
    const web = policyFor({ serverStorage: true, now: new Date(`${WEB_POLICY_EFFECTIVE_DATE}T00:00:00+09:00`) });
    for (const t of [web.draftLabel!, web.effective, web.note]) expect(DOC, t).toContain(t);
    const variants = [
      { turnstile: true, reminders: false },
      { turnstile: false, reminders: true },
      { turnstile: true, reminders: true },
      { turnstile: true, reminders: true, youtube: true },
    ].flatMap((o) => webPolicySections(o));
    for (const s of [...web.sections, ...variants]) {
      expect(DOC, s.title).toContain(s.title);
      for (const line of s.body.split("\n").filter((l) => l.trim() !== "")) expect(DOC, line).toContain(line);
    }
  });

  it("개정 안내 — 바뀌는 내용 요약이 문서에도 있다", () => {
    for (const c of WEB_POLICY_CHANGES) expect(DOC, c).toContain(c);
  });

  // 서비스 소개 저장 카드(빌드별 문구) 대조는 없앴다 — 서비스 소개 화면을 없앴다(2026-10-14 CPO 결정).
});
