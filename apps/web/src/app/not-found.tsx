import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { StatusPage } from "@/components/StatusPage";

/** 없는 주소. Next 기본 영어 화면 대신 김총무 모양으로 보여 준다 (응답 코드는 404 그대로) */
export default function NotFound() {
  return (
    <StatusPage title="찾을 수 없는 화면이에요" body="주소가 바뀌었거나 지워졌을 수 있어요.">
      <Link href="/" className={buttonVariants({ size: "lg", className: "w-full" })}>
        처음으로
      </Link>
    </StatusPage>
  );
}
