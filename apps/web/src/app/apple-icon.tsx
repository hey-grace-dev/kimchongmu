import { ImageResponse } from "next/og";
import { Suitcase } from "./icon";

// 아이폰 홈 화면 아이콘. iOS가 모서리를 알아서 둥글게 자르므로 네모 그대로 준다
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<Suitcase px={180} scale={0.78} rounded={false} />, size);
}
