import { cache } from "react";
import { fetchInvitePreview } from "@/lib/api";

/**
 * 같은 요청 안에서 페이지, 메타데이터(generateMetadata), OG 이미지가 모두 초대 정보를 쓴다.
 * React의 cache로 감싸면 한 요청 안에서는 API를 한 번만 부른다.
 */
export const getInvite = cache((code: string) => fetchInvitePreview(code.toUpperCase()));
