-- 내 송금 링크 (토스 toss.me / 카카오페이 송금 코드). 정산 화면에서 나에게 보낼 사람이 눌러 바로 송금한다.
-- 계좌번호는 받지 않는다: 링크는 앱이 열어 줄 뿐이고, 돈은 토스·카카오페이 안에서만 오간다.
ALTER TABLE users ADD COLUMN payment_link VARCHAR(200);
