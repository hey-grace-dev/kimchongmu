"use client";

import { useState, type FormEvent } from "react";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import type { PlaceCategory } from "@/lib/api";
import { useAddPlace } from "@/lib/placeQueries";
import { placeCategories } from "@/lib/places";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";

/**
 * 후보 올리기. 휴대폰에서 엄지로 쓰기 좋게 아래에서 올라오는 서랍(drawer)에 폼을 넣었다.
 * 장소 검색(지도 API)은 다음 단계라, 지금은 이름·주소·지도 링크를 직접 적는다.
 */
export function AddPlaceDrawer({ tripId }: { tripId: number }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<PlaceCategory>("food");
  const add = useAddPlace(tripId);
  const submitting = add.isPending;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (name: string) => (form.get(name) as string | null)?.trim() || undefined;

    try {
      // 성공하면 useAddPlace가 목록 캐시에 붙인다
      const place = await add.mutateAsync({
        name: value("name") ?? "",
        address: value("address"),
        localAddress: value("localAddress"),
        mapUrl: value("mapUrl"),
        category,
      });
      toast.success(`"${place.name}"을(를) 후보로 올렸어요`);
      setOpen(false);
      setCategory("food");
    } catch {
      toast.error("후보를 올리지 못했어요", { description: "지도 링크는 https:// 로 시작해야 해요." });
    }
  }

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>
        <PlusIcon /> 후보 올리기
      </DrawerTrigger>
      <DrawerContent>
        <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-md flex-col">
          <DrawerHeader>
            <DrawerTitle>가고 싶은 곳 올리기</DrawerTitle>
            <DrawerDescription>친구들이 투표하고, 총무가 확정해요.</DrawerDescription>
          </DrawerHeader>

          <div className="flex flex-col gap-4 px-4">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">분류</legend>
              <div className="flex flex-wrap gap-2">
                {placeCategories.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={category === value}
                    onClick={() => setCategory(value)}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                      category === value
                        ? "border-primary bg-accent font-semibold text-primary"
                        : "border-border text-muted-foreground hover:bg-muted",
                    )}
                  >
                    <Icon className="size-4" /> {label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-col gap-2">
              <Label htmlFor="place-name">이름</Label>
              <Input id="place-name" name="name" required maxLength={200} placeholder="가고 싶은 식당·카페·장소 이름" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="place-address">주소 (선택)</Label>
              <Input id="place-address" name="address" maxLength={500} placeholder="주소나 동네 이름" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="place-local-address">현지어 주소 (선택)</Label>
              <Input id="place-local-address" name="localAddress" maxLength={500} placeholder="택시 기사에게 보여줄 현지 글자 주소" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="place-map">지도 링크 (선택)</Label>
              <Input
                id="place-map"
                name="mapUrl"
                type="url"
                inputMode="url"
                maxLength={2000}
                placeholder="구글 지도·네이버 지도에서 공유한 링크"
              />
            </div>
          </div>

          <DrawerFooter>
            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? <Spinner /> : null}
              {submitting ? "올리는 중…" : "후보로 올리기"}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
