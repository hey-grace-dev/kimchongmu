"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createBooking,
  deleteAttachment,
  deleteBooking,
  fetchBookings,
  setBookingStatus,
  updateBooking,
  uploadAttachment,
  type Attachment,
  type Booking,
  type BookingInput,
  type BookingStatus,
} from "@/lib/api";
import { settleAndRefresh } from "@/lib/queryUtils";

/**
 * 예약·할 일 목록. 후보 목록(placeQueries)과 같은 방식:
 * - 정답은 서버(GET /api/trips/{id}/bookings), 화면은 그 사본(캐시)
 * - 실시간 이벤트(booking.*)가 오면 다시 불러온다 → useTripEvents
 * - 같은 목록을 바꾸는 요청은 같은 mutationKey를 써서, 마지막 요청이 끝날 때 한 번만 다시 불러온다
 */
export const bookingsKey = (tripId: number) => ["trips", tripId, "bookings"] as const;

export function useBookings(tripId: number) {
  return useQuery({
    queryKey: bookingsKey(tripId),
    queryFn: () => fetchBookings(tripId),
    refetchOnWindowFocus: false,
  });
}

function useBookingMutationBase(tripId: number) {
  const qc = useQueryClient();
  const key = bookingsKey(tripId);
  const setList = (fn: (list: Booking[]) => Booking[]) => qc.setQueryData<Booking[]>(key, (list) => (list ? fn(list) : list));
  const replace = (updated: Booking) => setList((list) => list.map((b) => (b.id === updated.id ? updated : b)));
  return { qc, key, setList, replace, onSettled: () => settleAndRefresh(qc, key) };
}

/**
 * 완료 체크·해제. 낙관적 업데이트: 체크 표시를 먼저 바꾸고 서버에 알린다.
 * 실패하면 그 항목만 원래대로 되돌린다.
 */
export function useSetBookingStatus(tripId: number) {
  const { qc, key, replace, onSettled } = useBookingMutationBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: ({ booking, status }: { booking: Booking; status: BookingStatus }) => setBookingStatus(booking.id, status),
    onMutate: async ({ booking, status }) => {
      await qc.cancelQueries({ queryKey: key });
      replace({ ...booking, status });
    },
    onSuccess: (updated) => replace(updated),
    onError: (_e, { booking }) => replace(booking),
    onSettled,
  });
}

export function useCreateBooking(tripId: number) {
  const { setList, key, onSettled } = useBookingMutationBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: (input: BookingInput) => createBooking(tripId, input),
    // 이벤트로 먼저 다시 불러와 이미 들어 있을 수도 있으니, 없을 때만 붙인다 (정렬은 다시 불러올 때 서버 순서로)
    onSuccess: (b) => setList((list) => (list.some((x) => x.id === b.id) ? list : [...list, b])),
    onSettled,
  });
}

export function useUpdateBooking(tripId: number) {
  const { replace, key, onSettled } = useBookingMutationBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: ({ id, input }: { id: number; input: BookingInput }) => updateBooking(id, input),
    onSuccess: (b) => replace(b),
    onSettled,
  });
}

export function useDeleteBooking(tripId: number) {
  const { setList, key, onSettled } = useBookingMutationBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: (booking: Booking) => deleteBooking(booking.id),
    onSuccess: (_v, booking) => setList((list) => list.filter((b) => b.id !== booking.id)),
    onSettled,
  });
}

/** 바우처 올리기. 성공하면 그 예약의 바우처 목록에 붙인다 (서버 순서는 다시 불러올 때 맞춰진다) */
export function useUploadAttachment(tripId: number) {
  const { setList, key, onSettled } = useBookingMutationBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: ({ bookingId, file }: { bookingId: number; file: File }) => uploadAttachment(bookingId, file),
    onSuccess: (a, { bookingId }) =>
      setList((list) =>
        list.map((b) => (b.id === bookingId && !b.attachments.some((x) => x.id === a.id) ? { ...b, attachments: [...b.attachments, a] } : b)),
      ),
    onSettled,
  });
}

export function useDeleteAttachment(tripId: number) {
  const { setList, key, onSettled } = useBookingMutationBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: (a: Attachment) => deleteAttachment(a.id),
    onSuccess: (_v, a) => setList((list) => list.map((b) => ({ ...b, attachments: b.attachments.filter((x) => x.id !== a.id) }))),
    onSettled,
  });
}
