package dev.kimchongmu.api.realtime

/**
 * 여행 화면을 보고 있는 멤버들에게 알릴 "무엇이 바뀌었는지".
 * 바뀐 내용 전체를 보내지 않고 종류와 id만 보낸다. 받은 쪽은 목록을 다시 불러온다.
 * - 데이터를 REST 한 곳에서만 읽으므로 권한 검사·응답 모양(votedByMe 등 사람마다 다른 값)을 두 번 만들지 않는다.
 * - 이벤트가 작아서 나중에 Redis로 서버 여러 대에 나눠 보내기도 쉽다.
 */
data class TripEvent(val tripId: Long, val type: String, val data: Map<String, Any>) {
    companion object {
        const val PLACE_CREATED = "place.created"
        const val PLACE_UPDATED = "place.updated" // 투표·취소, 확정·제외·되돌리기
        const val PLACE_DELETED = "place.deleted"
        const val ITINERARY_CREATED = "itinerary.created"
        const val ITINERARY_UPDATED = "itinerary.updated" // 시간·메모, 옮기기(다른 항목 순서도 바뀜)
        const val ITINERARY_DELETED = "itinerary.deleted"
        const val TRIP_UPDATED = "trip.updated" // 여행 날짜, 여행 삭제, 멤버 나감
        const val BOOKING_CREATED = "booking.created"
        const val BOOKING_UPDATED = "booking.updated" // 내용 고치기, 완료·되돌리기
        const val BOOKING_DELETED = "booking.deleted"
        const val EXPENSE_CREATED = "expense.created" // 지출이 바뀌면 정산 결과도 바뀐다
        const val EXPENSE_DELETED = "expense.deleted"
        const val CHECKLIST_UPDATED = "checklist.updated" // 공용 준비물 추가·체크·삭제 (개인 준비물은 알리지 않는다)

        fun place(type: String, tripId: Long, placeId: Long) = TripEvent(tripId, type, mapOf("placeId" to placeId))
        fun itinerary(type: String, tripId: Long, itemId: Long) = TripEvent(tripId, type, mapOf("itemId" to itemId))
        fun booking(type: String, tripId: Long, bookingId: Long) = TripEvent(tripId, type, mapOf("bookingId" to bookingId))
        fun expense(type: String, tripId: Long, expenseId: Long) = TripEvent(tripId, type, mapOf("expenseId" to expenseId))
        fun tripUpdated(tripId: Long) = TripEvent(tripId, TRIP_UPDATED, mapOf("tripId" to tripId))
        fun checklistUpdated(tripId: Long) = TripEvent(tripId, CHECKLIST_UPDATED, emptyMap())
    }
}
