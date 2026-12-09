import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "개인정보 처리방침" };

// 문의 이메일은 배포 환경 변수로 넣는다 (코드·저장소에 개인 이메일을 남기지 않게)
const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
const EFFECTIVE = "2026년 12월 9일";

/**
 * 개인정보 처리방침. 앱이 실제로 모으는 것과 그것이 저장·전달되는 곳을 그대로 적는다.
 * 데이터를 모으는 방식이 바뀌면(새 기능, 새 외부 서비스) 이 페이지도 같이 고친다.
 */
export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pt-10 pb-[calc(3rem+env(safe-area-inset-bottom))] text-sm leading-relaxed">
      <Link href="/" className="text-sm font-semibold text-primary">
        김총무
      </Link>
      <h1 className="mt-2 text-2xl font-bold">개인정보 처리방침</h1>
      <p className="mt-1 text-muted-foreground">시행일: {EFFECTIVE}</p>
      <p className="mt-4">
        김총무(이하 &ldquo;서비스&rdquo;)는 친구들과 단체 여행을 준비하는 데 꼭 필요한 정보만 받고, 그 목적으로만 씁니다. 광고나
        판매에 쓰지 않습니다.
      </p>

      <Section title="1. 받는 정보">
        <Table
          head={["언제", "무엇을"]}
          rows={[
            ["카카오로 로그인할 때", "카카오 회원번호, 닉네임, 프로필 사진 주소"],
            ["여행을 쓰는 동안", "여행 이름·날짜·목적지, 후보 장소와 투표, 일정, 예약·할 일, 준비물, 지출 기록"],
            ["바우처·여행 사진을 올릴 때", "올린 파일(예약 확인서·티켓 사진, 여행 표지 사진 등). 여권 사본처럼 민감한 파일은 꼭 필요할 때만 올려 주세요"],
            ["송금 링크를 넣을 때", "토스·카카오페이 송금 링크(넣은 경우에만). 나에게 보낼 돈이 있을 때 같은 여행 멤버의 정산 화면에 보입니다"],
            ["알림을 켤 때", "이 기기로 알림을 보내기 위한 주소와 암호화 키(브라우저가 만들어 줌)"],
            ["로그인 상태 유지", "로그인 쿠키(30일). 자바스크립트로 읽을 수 없게 저장합니다"],
          ]}
        />
        <p className="mt-2 text-muted-foreground">
          전화번호, 이메일, 실명, 결제 정보는 받지 않습니다. 정산은 금액만 계산하고 실제 송금은 하지 않으며, 계좌번호는 받지 않습니다. 지도의
          &ldquo;내 위치&rdquo; 버튼을 누르면 위치를 이 기기 지도에만 표시하고 서버로 보내지 않습니다.
        </p>
      </Section>

      <Section title="2. 쓰는 곳">
        <ul className="list-disc space-y-1 pl-5">
          <li>로그인과 여행 참여 확인 (같은 여행 멤버에게만 그 여행의 내용을 보여줌)</li>
          <li>후보 투표, 일정, 예약·할 일, 준비물, 정산 같은 기능 제공</li>
          <li>할 일 배정·마감 알림 (알림을 켠 경우에만)</li>
          <li>오류를 고치고 서비스를 안정적으로 운영하기 위한 기록 (오류가 났을 때만 오류 알림 서비스로 보냄)</li>
          <li>어떤 화면을 많이 쓰는지 보는 방문 통계. 쿠키를 쓰지 않고, 한 사람을 따라가지 않습니다</li>
        </ul>
      </Section>

      <Section title="3. 보관 기간과 삭제">
        <ul className="list-disc space-y-1 pl-5">
          <li>계정과 여행 정보: 삭제를 요청할 때까지. 요청하면 지체 없이 지웁니다.</li>
          <li>바우처·사진 파일: 그 파일이나 예약 항목, 여행을 지우면 파일 저장소에서도 함께 지워집니다.</li>
          <li>오류 기록: 오류 알림 서비스(Sentry)의 보관 기간(지금 쓰는 무료 요금제는 30일)이 지나면 지워집니다.</li>
          <li>알림 구독: 알림을 끄거나 기기에서 구독이 사라지면 지웁니다.</li>
          <li>
            휴대폰에 저장된 오프라인 사본: 이 기기 안에만 있고, 로그아웃하거나 로그인이 만료되면 지웁니다.
          </li>
          <li>개인 준비물은 본인만 볼 수 있고, 같은 여행 멤버에게도 보이지 않습니다.</li>
        </ul>
      </Section>

      <Section title="4. 맡기는 곳과 국외 이전">
        <p>서비스를 운영하기 위해 아래 회사의 서버를 씁니다. 일부는 한국 밖에 있습니다.</p>
        <Table
          head={["회사 (위치)", "하는 일", "전달되는 정보"]}
          rows={[
            ["Neon (싱가포르)", "데이터베이스", "위 1번의 모든 정보"],
            ["Render (싱가포르)", "API 서버", "위 1번의 모든 정보(처리 중)"],
            ["Cloudflare (미국)", "파일 저장소(R2)", "올린 바우처·사진 파일"],
            ["Sentry (미국)", "오류 알림", "오류가 났을 때의 오류 내용, 화면 주소, 브라우저 종류. 이름·쿠키·입력한 내용은 보내지 않음"],
            ["Vercel (미국 회사, 서버는 서울 등)", "웹 화면 제공, 방문 통계", "접속 기록(IP, 브라우저 정보), 본 화면 종류(여행 번호·초대 코드는 지우고 보냄)"],
            ["카카오 (한국)", "로그인", "로그인 요청"],
            ["Google (미국)", "장소·목적지 검색, 크롬 알림 전달", "검색어와 여행 목적지 좌표, 알림 내용(암호화)"],
            ["Apple·Mozilla·Microsoft (미국)", "사파리·파이어폭스·엣지 알림 전달", "알림 내용(암호화)"],
            ["OpenFreeMap (유럽)", "지도 그림", "지도를 볼 때의 접속 기록(IP)"],
          ]}
        />
        <p className="mt-2 text-muted-foreground">
          정보는 서비스를 쓰는 동안 네트워크로 전달되며, 위 3번의 기간 동안 보관됩니다. 국외 이전을 원하지 않으면 서비스를
          이용하지 않거나 삭제를 요청할 수 있습니다. 다만 그 경우 서비스를 쓸 수 없습니다.
        </p>
      </Section>

      <Section title="5. 지키는 방법">
        <ul className="list-disc space-y-1 pl-5">
          <li>모든 통신은 암호화(https)합니다.</li>
          <li>여행 내용은 그 여행의 멤버에게만 보여주고, 멤버가 아니면 여행이 있는지조차 알려주지 않습니다.</li>
          <li>바우처 파일은 공개 주소가 없고, 로그인한 멤버만 열 수 있습니다.</li>
          <li>로그인 쿠키는 자바스크립트로 읽을 수 없고, 다른 사이트가 몰래 보내는 요청(POST 등)에는 붙지 않게 설정합니다.</li>
        </ul>
      </Section>

      <Section title="6. 제휴 링크">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            숙소·입장권·준비물 등을 찾아볼 수 있게 바깥 예약·쇼핑 사이트(부킹닷컴, 클룩, 쿠팡 등)로 가는 링크를 보여 줍니다. 이 링크로
            예약·구매하면 김총무가 수수료를 받을 수 있지만, 가격은 같습니다.
          </li>
          <li>링크에는 여행 도시·날짜·인원 수, 장소나 물건 이름만 들어갑니다. 이름·연락처 같은 개인정보는 넘기지 않습니다.</li>
          <li>링크를 누른 뒤의 예약·결제는 그 사이트의 약관과 개인정보 처리방침을 따릅니다.</li>
        </ul>
      </Section>

      <Section title="7. 내 권리">
        <p>
          내 정보를 보거나, 고치거나, 지우거나, 처리를 멈춰 달라고 요청할 수 있습니다. 아래 연락처로 알려 주시면 확인 후 바로
          처리합니다. 만 14세 미만은 이용할 수 없습니다.
        </p>
      </Section>

      <Section title="8. 문의">
        <p>
          개인정보 보호 책임자: 김총무 운영자
          <br />
          연락처: {CONTACT ? <a className="font-semibold text-primary underline" href={`mailto:${CONTACT}`}>{CONTACT}</a> : "운영자에게 직접 연락해 주세요"}
        </p>
        <p className="mt-2 text-muted-foreground">
          개인정보 침해 신고·상담: 개인정보침해신고센터(privacy.kisa.or.kr, 국번 없이 118), 개인정보분쟁조정위원회(kopico.go.kr,
          1833-6972)
        </p>
      </Section>

      <Section title="9. 바뀔 때">
        <p>이 방침이 바뀌면 시행 7일 전부터 이 페이지에 알립니다.</p>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-base font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-left text-xs">
        <thead className="bg-muted">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className="border-t border-border align-top">
              {row.map((cell, i) => (
                <td key={i} className="px-3 py-2">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
