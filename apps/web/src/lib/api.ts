/**
 * API를 부를 때 앞에 붙일 주소
 * - 브라우저: "" (같은 웹 주소의 /api/... 로 요청 → next.config.ts의 rewrites가 API 서버로 전달)
 * - 서버(초대 페이지, 카톡 미리보기 이미지): 프록시를 거칠 필요 없이 API 서버로 바로 요청
 */
export const API_BASE_URL =
  typeof window === "undefined" ? (process.env.API_ORIGIN ?? "http://localhost:8080") : "";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    throw new ApiError(res.status, `${init?.method ?? "GET"} ${path} failed: ${res.status}`);
  }
  return (await res.json()) as T;
}

export type HealthResponse = { status: "ok"; version: string };

/** demo: "로그인 없이 둘러보기"로 들어온 사람 (하루 뒤 데이터가 지워진다) */
export type Me = {
  id: number;
  nickname: string;
  avatarUrl: string | null;
  demo?: boolean;
  /** 내 송금 링크 (토스 toss.me / 카카오페이 송금 코드) */
  paymentLink?: string | null;
};

/** 지금 로그인한 사람. 로그인 안 했으면 null (401 오류 대신 200 + null로 받는다) */
export async function fetchMe(): Promise<Me | null> {
  return (await apiFetch<{ user: Me | null }>("/api/auth/session")).user;
}

/** 로그인 없이 둘러보기: 서버가 방문자 전용 데모 여행을 만들고 데모 사용자로 로그인시킨다 */
export async function startDemo(): Promise<{ tripId: number }> {
  // 우리 화면에서 보낸 요청이라는 표시 (다른 사이트가 몰래 둘러보기로 로그인시키는 것을 서버가 막는다)
  return apiFetch<{ tripId: number }>("/api/auth/demo", { method: "POST", headers: { "X-Kimchongmu-Demo": "1" } });
}

export async function logout(): Promise<void> {
  await fetch(`${API_BASE_URL}/api/auth/logout`, { method: "POST", credentials: "include" });
}

export type Role = "organizer" | "member";

export type Member = { id: number; nickname: string; avatarUrl: string | null; role: Role };

export type Trip = {
  id: number;
  title: string;
  city: string | null;
  startDate: string | null; // "2027-01-10"
  endDate: string | null;
  baseCurrency: string;
  inviteCode: string;
  /** 목적지 좌표·나라 (목적지를 검색해서 골랐을 때만) */
  lat: number | null;
  lng: number | null;
  countryCode: string | null;
  /** 목적지 나라의 통화 (HK → HKD). 지출 기록할 때 기본 통화 */
  localCurrency: string | null;
  myRole: Role;
  members: Member[];
  /** 표지 사진 주소. 없으면 null (화면은 기본 남색) */
  coverUrl: string | null;
};

export type TripSummary = Pick<Trip, "id" | "title" | "city" | "startDate" | "endDate" | "myRole" | "inviteCode" | "coverUrl"> & {
  memberCount: number;
};

export type InvitePreview = Pick<Trip, "title" | "city" | "startDate" | "endDate"> & {
  organizerNickname: string;
  memberCount: number;
};

export type CreateTripInput = {
  title: string;
  city?: string;
  startDate?: string;
  endDate?: string;
  baseCurrency?: string;
  lat?: number;
  lng?: number;
  countryCode?: string;
};

export const createTrip = (input: CreateTripInput) =>
  apiFetch<Trip>("/api/trips", { method: "POST", body: JSON.stringify(input) });

export const fetchMyTrips = () => apiFetch<TripSummary[]>("/api/trips");

export const fetchTrip = (id: string | number) => apiFetch<Trip>(`/api/trips/${id}`);

/** 지난 여행 기록: 여행마다 다녀온 일정 (날짜·순서대로). 일정이 없는 여행은 빠진다 */
export type MemoryStop = { name: string; emoji: string | null; category: PlaceCategory | null; isPlace: boolean };
export type TripMemory = { tripId: number; stops: MemoryStop[] };
export const fetchMemories = () => apiFetch<TripMemory[]>("/api/trips/memories");

/** 총무: 표지 사진 올리기·바꾸기 (multipart) */
export async function uploadTripCover(tripId: number, image: Blob): Promise<Trip> {
  const body = new FormData();
  body.append("file", image, "cover.jpg");
  const res = await fetch(`${API_BASE_URL}/api/trips/${tripId}/cover`, { method: "POST", credentials: "include", body });
  if (!res.ok) throw new ApiError(res.status, `POST /api/trips/${tripId}/cover failed: ${res.status}`);
  return (await res.json()) as Trip;
}

/** 총무: 표지 사진 지우기 (기본 남색으로) */
export async function deleteTripCover(tripId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/trips/${tripId}/cover`, { method: "DELETE", credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, `DELETE /api/trips/${tripId}/cover failed: ${res.status}`);
}

/** 총무: 여행 삭제 (모든 멤버에게서 사라진다). 응답 본문이 없어서(204) 직접 부른다 */
export async function deleteTrip(tripId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/trips/${tripId}`, { method: "DELETE", credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, `DELETE /api/trips/${tripId} failed: ${res.status}`);
}

/** 멤버: 여행에서 나가기 (내 목록에서만 사라진다). 지출에 얽혀 있으면 409 */
export async function leaveTrip(tripId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/trips/${tripId}/members/me`, { method: "DELETE", credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, `DELETE /api/trips/${tripId}/members/me failed: ${res.status}`);
}

export const joinInvite = (code: string) =>
  apiFetch<{ tripId: number }>(`/api/invites/${encodeURIComponent(code)}/join`, { method: "POST" });

export type PlaceStatus = "candidate" | "confirmed" | "dropped";

export type PlaceCategory = "food" | "cafe" | "sight" | "shopping" | "activity" | "etc";

export type Voter = { id: number; nickname: string; avatarUrl: string | null };

export type Place = {
  id: number;
  name: string;
  address: string | null;
  /** 현지어 주소 (택시 기사에게 보여주기) */
  localAddress: string | null;
  lat: number | null;
  lng: number | null;
  mapUrl: string | null;
  category: PlaceCategory | null;
  /** 장소 검색으로 올렸을 때의 Google 장소 ID. 있으면 사진을 띄운다 (placePhotoUrl) */
  googlePlaceId: string | null;
  /** 사진이 없을 때 보여줄 이모지 (올린 사람이 고름). null이면 분류 기본 이모지 */
  emoji: string | null;
  status: PlaceStatus;
  addedBy: Voter;
  addedByMe: boolean;
  voteCount: number;
  votedByMe: boolean;
  voters: Voter[];
  createdAt: string;
};

export type AddPlaceInput = {
  name: string;
  address?: string;
  localAddress?: string;
  mapUrl?: string;
  category?: PlaceCategory;
  lat?: number;
  lng?: number;
  googlePlaceId?: string;
  emoji?: string;
};

/** 장소 검색(Google Places를 우리 API가 대신 부름) */
export type GeoSuggestion = { placeId: string; main: string; secondary: string | null };

export type GeoPlace = {
  placeId: string;
  name: string;
  address: string | null;
  localAddress: string | null;
  lat: number | null;
  lng: number | null;
  countryCode: string | null;
  /** 그 나라 통화 (HK → HKD) */
  currency: string | null;
  mapUrl: string | null;
  category: PlaceCategory;
};

/** 검색 기능이 켜져 있는지. 키가 없거나 로그인 전이면 false → 직접 입력만 */
export async function fetchGeoEnabled(): Promise<boolean> {
  try {
    return (await apiFetch<{ enabled: boolean }>("/api/geo/status")).enabled;
  } catch {
    return false;
  }
}

export const geoAutocomplete = (q: string, session: string, kind: "city" | "place", bias?: { lat: number; lng: number }) =>
  apiFetch<GeoSuggestion[]>(
    `/api/geo/autocomplete?q=${encodeURIComponent(q)}&session=${session}&kind=${kind}` +
      (bias ? `&lat=${bias.lat}&lng=${bias.lng}` : ""),
  );

export const geoPlace = (placeId: string, session: string) =>
  apiFetch<GeoPlace>(`/api/geo/places/${encodeURIComponent(placeId)}?session=${session}`);

/** 지도에서 찾기: 검색어에 맞는 장소 여러 곳(좌표 포함). near(지도 가운데) 근처를 먼저 */
export const geoSearch = (q: string, near?: { lat: number; lng: number }) =>
  apiFetch<GeoPlace[]>(
    `/api/geo/search?q=${encodeURIComponent(q)}` + (near ? `&lat=${near.lat.toFixed(5)}&lng=${near.lng.toFixed(5)}` : ""),
  );

export const fetchRecommendations = (tripId: number) => apiFetch<GeoPlace[]>(`/api/trips/${tripId}/recommendations`);

export const fetchPlaces = (tripId: number) => apiFetch<Place[]>(`/api/trips/${tripId}/places`);

export const addPlace = (tripId: number, input: AddPlaceInput) =>
  apiFetch<Place>(`/api/trips/${tripId}/places`, { method: "POST", body: JSON.stringify(input) });

/** 투표(on=true)·취소(on=false). 같은 요청을 여러 번 보내도 결과가 같다 */
export const setVote = (placeId: number, on: boolean) =>
  apiFetch<Place>(`/api/places/${placeId}/vote`, { method: on ? "PUT" : "DELETE" });

/** 총무 전용: 확정·제외·후보로 되돌리기 */
export const changePlaceStatus = (placeId: number, action: "confirm" | "drop" | "reopen") =>
  apiFetch<Place>(`/api/places/${placeId}/${action}`, { method: "POST" });

/** 사진 대신 보여줄 이모지 바꾸기 (올린 사람·총무). null이면 분류 기본값으로 */
export const changePlaceEmoji = (placeId: number, emoji: string | null) =>
  apiFetch<Place>(`/api/places/${placeId}/emoji`, { method: "PUT", body: JSON.stringify({ emoji }) });

/** 지우기는 응답 본문이 없어서(204) apiFetch 대신 직접 부른다 */
export async function deletePlace(placeId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/places/${placeId}`, { method: "DELETE", credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, `DELETE /api/places/${placeId} failed: ${res.status}`);
}

/** 총무 전용: 여행 날짜 정하기·바꾸기 */
export const updateTripDates = (tripId: number, startDate: string, endDate: string) =>
  apiFetch<Trip>(`/api/trips/${tripId}/dates`, { method: "PUT", body: JSON.stringify({ startDate, endDate }) });

/** 목적지 바꾸기. 검색으로 고르면 좌표·나라도, 직접 적으면 이름만. city를 비우면 목적지가 지워진다 */
export const updateTripDestination = (
  tripId: number,
  input: { city?: string; lat?: number; lng?: number; countryCode?: string },
) => apiFetch<Trip>(`/api/trips/${tripId}/destination`, { method: "PUT", body: JSON.stringify(input) });

export type ItineraryPlace = Pick<
  Place,
  "id" | "name" | "address" | "localAddress" | "mapUrl" | "category" | "lat" | "lng" | "googlePlaceId" | "emoji"
>;

/** Google 장소 사진 주소. 우리 API가 사진 주소로 보내 준다(없으면 404 → 기본 이미지). 같은 출처라 로그인 쿠키가 함께 간다 */
export const placePhotoUrl = (googlePlaceId: string) => `/api/geo/photo/${encodeURIComponent(googlePlaceId)}`;

export type ItineraryItem = {
  id: number;
  dayDate: string; // "2027-01-10"
  sortOrder: number;
  startTime: string | null; // "09:30"
  memo: string | null;
  /** 직접 적은 일정의 이름. 장소 일정이면 null이고 place.name을 쓴다 */
  title: string | null;
  /** 낙관적 잠금용. 고칠 때 이 값을 같이 보내고, 그사이 누가 바꿨으면 409 */
  version: number;
  place: ItineraryPlace | null;
  /** 직접 적은 일정에 붙인 지도 위치 (지도에서 주소 찾기). 장소 일정이면 null이고 place의 좌표를 쓴다 */
  location: { lat: number; lng: number; address: string | null } | null;
};

export const itemName = (item: ItineraryItem) => item.place?.name ?? item.title ?? "";

/** 일정의 지도 위치: 장소 일정이면 장소 좌표, 직접 적은 일정이면 붙인 위치. 없으면 null */
export function itemPoint(item: ItineraryItem): { lat: number; lng: number } | null {
  if (item.place?.lat != null && item.place.lng != null) return { lat: item.place.lat, lng: item.place.lng };
  if (item.location) return { lat: item.location.lat, lng: item.location.lng };
  return null;
}

/** 일정의 주소 (장소 주소 또는 붙인 위치의 주소) */
export const itemAddress = (item: ItineraryItem) => item.place?.address ?? item.location?.address ?? null;

/** 일정 순서: 같은 날 안에서 sortOrder, 같으면 먼저 만든 것 */
export const byItineraryOrder = (a: ItineraryItem, b: ItineraryItem) => a.sortOrder - b.sortOrder || a.id - b.id;

/** 그날 일정 (순서대로) */
export const itemsOfDay = (items: ItineraryItem[], day: string) => items.filter((i) => i.dayDate === day).sort(byItineraryOrder);

export const fetchItinerary = (tripId: number) => apiFetch<ItineraryItem[]>(`/api/trips/${tripId}/itinerary`);

/** 지도에서 새로 찾은 장소를 바로 일정에 넣을 때. 서버가 확정된 장소로 함께 만든다 */
export type NewItineraryPlace = {
  name: string;
  address?: string;
  category?: PlaceCategory;
  lat?: number;
  lng?: number;
  googlePlaceId?: string;
};

export type AddItineraryInput = { placeId?: number; title?: string; dayDate: string; place?: NewItineraryPlace };

export const addItineraryItem = (tripId: number, input: AddItineraryInput) =>
  apiFetch<ItineraryItem>(`/api/trips/${tripId}/itinerary`, { method: "POST", body: JSON.stringify(input) });

/** 옮기기: dayDate의 afterItemId 다음으로(null이면 맨 앞). 다른 항목 순서도 바뀌므로 일정 전체를 돌려받는다 */
export const moveItineraryItem = (itemId: number, input: { version: number; dayDate: string; afterItemId: number | null }) =>
  apiFetch<ItineraryItem[]>(`/api/itinerary/${itemId}/position`, { method: "PUT", body: JSON.stringify(input) });

export const updateItineraryItem = (
  itemId: number,
  input: { version: number; startTime: string | null; memo: string | null; title: string | null },
) => apiFetch<ItineraryItem>(`/api/itinerary/${itemId}`, { method: "PUT", body: JSON.stringify(input) });

/** 직접 적은 일정의 지도 위치 붙이기·떼기(null) */
export const updateItineraryLocation = (
  itemId: number,
  version: number,
  location: { lat: number; lng: number; address: string | null } | null,
) =>
  apiFetch<ItineraryItem>(`/api/itinerary/${itemId}/location`, {
    method: "PUT",
    body: JSON.stringify({ version, ...(location ?? {}) }),
  });

export async function deleteItineraryItem(itemId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/itinerary/${itemId}`, { method: "DELETE", credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, `DELETE /api/itinerary/${itemId} failed: ${res.status}`);
}

export type BookingType = "flight" | "stay" | "ticket" | "etc";
export type BookingStatus = "todo" | "booked";

export type Booking = {
  id: number;
  title: string;
  type: BookingType;
  status: BookingStatus;
  assignee: Voter | null;
  assignedToMe: boolean;
  createdByMe: boolean;
  dueDate: string | null; // "2027-01-03"
  memo: string | null;
  /** 바우처(예약 확인서·티켓 사진 등) */
  attachments: Attachment[];
  createdAt: string;
};

export type Attachment = {
  id: number;
  fileName: string;
  mime: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedByMe: boolean;
  /** 파일을 여는 주소. 웹 주소 기준 상대 경로라 로그인 쿠키가 그대로 붙는다 */
  url: string;
  createdAt: string;
};

/** 만들기·고치기에 함께 쓴다. 고칠 때도 모든 칸을 보낸다(null = 지우기) */
export type BookingInput = {
  title: string;
  type: BookingType;
  assigneeId: number | null;
  dueDate: string | null;
  memo: string | null;
};

export const fetchBookings = (tripId: number) => apiFetch<Booking[]>(`/api/trips/${tripId}/bookings`);

export const createBooking = (tripId: number, input: BookingInput) =>
  apiFetch<Booking>(`/api/trips/${tripId}/bookings`, { method: "POST", body: JSON.stringify(input) });

export const updateBooking = (bookingId: number, input: BookingInput) =>
  apiFetch<Booking>(`/api/bookings/${bookingId}`, { method: "PUT", body: JSON.stringify(input) });

/** 완료(booked)·되돌리기(todo). 같은 요청을 여러 번 보내도 결과가 같다 */
export const setBookingStatus = (bookingId: number, status: BookingStatus) =>
  apiFetch<Booking>(`/api/bookings/${bookingId}/status`, { method: "PUT", body: JSON.stringify({ status }) });

export async function deleteBooking(bookingId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/bookings/${bookingId}`, { method: "DELETE", credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, `DELETE /api/bookings/${bookingId} failed: ${res.status}`);
}

/**
 * 바우처 올리기. 파일은 JSON이 아니라 multipart(FormData)로 보낸다.
 * Content-Type은 직접 정하지 않는다: 브라우저가 경계 문자열(boundary)을 붙여 알아서 넣는다.
 */
export async function uploadAttachment(bookingId: number, file: File): Promise<Attachment> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch(`${API_BASE_URL}/api/bookings/${bookingId}/attachments`, {
    method: "POST",
    credentials: "include",
    body,
  });
  if (!res.ok) throw new ApiError(res.status, `POST /api/bookings/${bookingId}/attachments failed: ${res.status}`);
  return (await res.json()) as Attachment;
}

export async function deleteAttachment(attachmentId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/attachments/${attachmentId}`, { method: "DELETE", credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, `DELETE /api/attachments/${attachmentId} failed: ${res.status}`);
}

export type Person = { id: number; nickname: string; avatarUrl: string | null };

/** 금액은 모두 통화의 최소 단위 정수 (KRW 10000 → 10000, HKD 123.45 → 12345) */
export type Expense = {
  id: number;
  title: string;
  amount: number;
  currency: string;
  rateToBase: number;
  /** 여행 기준 통화로 바꾼 금액(최소 단위) */
  amountInBase: number;
  payer: Person;
  shares: { person: Person; amount: number }[];
  canDelete: boolean;
  spentAt: string;
};

export type CreateExpenseInput = {
  title: string;
  amount: number;
  currency: string;
  rateToBase: number;
  payerId: number;
  participantIds: number[];
};

/** 금액은 모두 기준 통화의 최소 단위. net: 받을 돈(+) / 낼 돈(-) */
export type SettlementResult = {
  baseCurrency: string;
  totalSpent: number;
  balances: { person: Person; paid: number; owed: number; net: number }[];
  /** toPaymentLink: 받는 사람이 등록한 송금 링크 (없으면 비어 있음) */
  transfers: { from: Person; to: Person; amount: number; toPaymentLink?: string | null }[];
};

export type ExchangeRate = { from: string; to: string; rate: number; date: string };

export const fetchExpenses = (tripId: number) => apiFetch<Expense[]>(`/api/trips/${tripId}/expenses`);

export const createExpense = (tripId: number, input: CreateExpenseInput) =>
  apiFetch<Expense>(`/api/trips/${tripId}/expenses`, { method: "POST", body: JSON.stringify(input) });

export async function deleteExpense(expenseId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/expenses/${expenseId}`, { method: "DELETE", credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, `DELETE /api/expenses/${expenseId} failed: ${res.status}`);
}

/** 내 송금 링크 등록·바꾸기 (null이면 지우기). 토스·카카오페이 주소만 받고, 아니면 400 */
export const updatePaymentLink = (link: string | null) =>
  apiFetch<{ link: string | null }>("/api/me/payment-link", { method: "PUT", body: JSON.stringify({ link }) });

export const fetchSettlement = (tripId: number) => apiFetch<SettlementResult>(`/api/trips/${tripId}/settlement`);

/** 지금 환율. 지원하지 않는 통화면 null (직접 입력) */
export async function fetchExchangeRate(from: string, to: string): Promise<ExchangeRate | null> {
  try {
    return await apiFetch<ExchangeRate>(`/api/exchange-rates?from=${from}&to=${to}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/** 초대 미리보기 (로그인 불필요). 서버 컴포넌트와 OG 이미지에서도 쓴다. 없는 코드면 null */
export async function fetchInvitePreview(code: string): Promise<InvitePreview | null> {
  try {
    return await apiFetch<InvitePreview>(`/api/invites/${encodeURIComponent(code)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/**
 * 카카오 로그인 시작 주소. 페이지 이동(링크)으로 열어야 한다.
 * next: 로그인 후 돌아올 경로 (예: 초대 링크 "/invite/ABC123")
 */
export function kakaoLoginUrl(next = "/"): string {
  // 서버에서 그려도 항상 웹 주소 기준 상대 경로. 로그인 쿠키가 웹 주소에 심어져야 하기 때문
  return `/api/auth/kakao/login?next=${encodeURIComponent(next)}`;
}

/** 준비물. personal=false면 공용(멤버 모두), true면 나만 보는 개인 준비물 */
export type ChecklistItem = {
  id: number;
  title: string;
  personal: boolean;
  done: boolean;
  /** 공용 준비물을 챙긴 사람 */
  doneBy: string | null;
  canDelete: boolean;
};

export const fetchChecklist = (tripId: number) => apiFetch<ChecklistItem[]>(`/api/trips/${tripId}/checklist`);

export const addChecklistItem = (tripId: number, input: { title: string; personal: boolean }) =>
  apiFetch<ChecklistItem>(`/api/trips/${tripId}/checklist`, { method: "POST", body: JSON.stringify(input) });

export const addSuggestedChecklist = (tripId: number, personal: boolean) =>
  apiFetch<ChecklistItem[]>(`/api/trips/${tripId}/checklist/suggested`, { method: "POST", body: JSON.stringify({ personal }) });

export const setChecklistDone = (id: number, done: boolean) =>
  apiFetch<ChecklistItem>(`/api/checklist/${id}/done`, { method: "PUT", body: JSON.stringify({ done }) });

export async function deleteChecklistItem(id: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/checklist/${id}`, { method: "DELETE", credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, `DELETE /api/checklist/${id} failed: ${res.status}`);
}
