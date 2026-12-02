/**
 * 웹 푸시 알림용 VAPID 키 한 쌍을 만든다.
 *   node scripts/vapid-keys.mjs
 * 출력된 두 줄을 Render(api 서비스 → Environment)에 넣는다. 비밀키는 채팅·깃에 올리지 않는다.
 * 키를 바꾸면 이미 켜 둔 알림 구독이 모두 무효가 되니 한 번 만들면 계속 쓴다.
 */
import { generateKeyPairSync } from "node:crypto";

const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pub = publicKey.export({ format: "jwk" });
const priv = privateKey.export({ format: "jwk" });
const b64url = (buf) => buf.toString("base64url");
// 공개키는 0x04 + x + y (65바이트), 비밀키는 d (32바이트) — 브라우저와 web-push 라이브러리가 쓰는 형식
const raw = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x, "base64url"), Buffer.from(pub.y, "base64url")]);
console.log(`VAPID_PUBLIC_KEY=${b64url(raw)}`);
console.log(`VAPID_PRIVATE_KEY=${priv.d}`);
