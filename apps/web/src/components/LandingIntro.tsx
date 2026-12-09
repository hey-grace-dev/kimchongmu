import Image from "next/image";
import { BellRingIcon, ClipboardCheckIcon, LinkIcon, VoteIcon, WalletIcon, WifiOffIcon, ZapIcon } from "lucide-react";
import { Carousel, CarouselContent, CarouselItem } from "@/components/ui/carousel";

/**
 * 첫 화면 소개 (로그인 전에만 보인다).
 * 처음 온 총무와 채용 담당자가 30초 안에 "무엇을, 누구를 위해" 하는지 알 수 있게.
 * 위에서부터: 이렇게 써요(3단계) → 화면 미리보기 → 총무를 위한 기능 → 자주 묻는 질문.
 * 시작 버튼은 HomeMain이 위·아래에 둔다.
 */

const STEPS = [
  { icon: LinkIcon, title: "링크 하나 공유", body: "여행을 만들고 단톡방에 링크를 올려요. 친구들은 앱 설치 없이 카카오로 들어와요." },
  { icon: VoteIcon, title: "투표로 결정", body: "가고 싶은 곳을 올리고 하트로 투표해요. 총무가 확정하면 날짜별 일정으로." },
  { icon: ClipboardCheckIcon, title: "나눠 맡고 정산", body: "예약은 담당을 정해 나누고, 쓴 돈을 적으면 누가 누구에게 얼마 보낼지 계산해요." },
];

const SHOTS = [
  { src: "/landing/home.jpg", caption: "남은 일과 장소 투표가 첫 화면에" },
  { src: "/landing/itinerary.jpg", caption: "날짜별 일정과 동선 지도" },
  { src: "/landing/bookings.jpg", caption: "예약·할 일은 담당을 나눠서" },
  { src: "/landing/settlement.jpg", caption: "엔화로 써도 원화로 최소 송금" },
];

const FOR_ORGANIZER = [
  { icon: ClipboardCheckIcon, title: "할 일 담당자·마감일", body: "\"숙소는 지수, 티켓은 수아\". 누가 뭘 끝냈는지 진행 막대로 한눈에." },
  { icon: BellRingIcon, title: "마감 알림", body: "맡긴 일은 바로, 마감이 다가오면 아침에 알려요. 출발 전 빠진 예약도 챙겨요." },
  { icon: WifiOffIcon, title: "인터넷 없이 열리는 당일 모드", body: "해외에서 데이터가 끊겨도 오늘 일정, 택시용 현지어 주소, 바우처가 열려요." },
  { icon: WalletIcon, title: "여러 통화 정산", body: "엔화·달러로 쓴 돈을 기준 통화로 바꿔, 송금 횟수가 가장 적게 정리해요." },
  { icon: ZapIcon, title: "실시간 반영", body: "친구가 투표하거나 할 일을 끝내면 새로고침 없이 바로 보여요." },
];

const FAQ = [
  { q: "친구들도 앱을 설치해야 하나요?", a: "아니요. 카톡으로 받은 링크를 누르고 카카오로 로그인하면 바로 참여해요." },
  { q: "무료인가요?", a: "네, 무료예요. 숙소·투어 링크 중 일부는 제휴 링크라 예약하면 김총무가 수수료를 받을 수 있어요. 가격은 같아요." },
  { q: "로그인 없이 먼저 볼 수 있나요?", a: "\"로그인 없이 둘러보기\"를 누르면 예시 여행이 만들어져요. 마음껏 눌러 봐도 되고, 하루 뒤 사라져요." },
];

export function LandingIntro() {
  return (
    <div className="mt-14 flex flex-col gap-14">
      <section aria-labelledby="landing-steps">
        <h2 id="landing-steps" className="text-xl font-extrabold">
          이렇게 써요
        </h2>
        <ol className="mt-4 flex flex-col gap-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3 rounded-2xl border border-border p-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-extrabold text-primary-foreground">
                {i + 1}
              </span>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-bold">
                  <s.icon className="size-4 text-primary" aria-hidden /> {s.title}
                </p>
                <p className="mt-1 text-sm text-text-muted break-keep">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="landing-shots">
        <h2 id="landing-shots" className="text-xl font-extrabold">
          화면 미리보기
        </h2>
        <p className="mt-1 text-sm text-text-muted">옆으로 넘겨 보세요</p>
        <Carousel opts={{ align: "start" }} className="mt-4 -mr-5">
          <CarouselContent className="-ml-3">
            {SHOTS.map((s) => (
              <CarouselItem key={s.src} className="basis-[62%] pl-3">
                <figure>
                  <Image
                    src={s.src}
                    alt={s.caption}
                    width={554}
                    height={1200}
                    sizes="(max-width: 448px) 62vw, 270px"
                    className="h-auto w-full rounded-2xl border border-border shadow-md"
                  />
                  <figcaption className="mt-2 text-center text-xs font-semibold text-text-muted">{s.caption}</figcaption>
                </figure>
              </CarouselItem>
            ))}
          </CarouselContent>
        </Carousel>
      </section>

      <section aria-labelledby="landing-organizer">
        <h2 id="landing-organizer" className="text-xl font-extrabold break-keep">
          총무 혼자 다 챙기지 않아도 돼요
        </h2>
        <ul className="mt-4 flex flex-col gap-4">
          {FOR_ORGANIZER.map((f) => (
            <li key={f.title} className="flex gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <f.icon className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-bold">{f.title}</p>
                <p className="mt-0.5 text-sm text-text-muted break-keep">{f.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="landing-faq">
        <h2 id="landing-faq" className="text-xl font-extrabold">
          자주 묻는 질문
        </h2>
        <dl className="mt-4 flex flex-col divide-y divide-border rounded-2xl border border-border">
          {FAQ.map((f) => (
            <div key={f.q} className="p-4">
              <dt className="font-bold">{f.q}</dt>
              <dd className="mt-1 text-sm text-text-muted break-keep">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
