import { HistoryOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Alert, Card, Segmented, Skeleton } from "antd";
import { useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import PageHeader from "../../../components/common/PageHeader";
import { getRoom } from "../../../service/api/rooms";
import persistMiddleware from "../../../service/zustand/middleware/persistMiddleware";
import RoomHistoryView from "./components/RoomHistoryView.jsx";

export default function RoomHistoryPage() {
    const { user, currentApartmentId } = persistMiddleware();
    const profileId = user?.userPayLoad?.user?.id;
    const [params, setParams] = useSearchParams();
    const roomId = params.get("room") || "";
    const floor = params.get("floor") || sessionStorage.getItem("rh-floor") || "all";

    const { data, isLoading, error } = useQuery({
        queryKey: ["listRoom", profileId, currentApartmentId],
        queryFn: () => getRoom(profileId, currentApartmentId),
        enabled: !!profileId,
    });
    const rooms = data?.result || [];

    const floors = useMemo(
        () => [...new Set(rooms.map((r) => r.floor).filter((f) => f !== undefined && f !== null && f !== ""))]
            .sort((a, b) => Number(a) - Number(b)),
        [rooms]
    );
    const floorRooms = floor === "all" ? rooms : rooms.filter((r) => String(r.floor ?? "") === floor);

    const update = (next) => {
        const p = new URLSearchParams(params);
        Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
        setParams(p, { replace: true });
    };

    // ห้องที่เลือกไม่อยู่ในชั้นนี้ → เลือกห้องแรกของชั้น
    useEffect(() => {
        if (!rooms.length) return;
        if (!roomId || !floorRooms.some((r) => r._id === roomId)) {
            const first = [...floorRooms].sort((a, b) => (a.floor ?? 0) - (b.floor ?? 0)
                || String(a.roomNumber).localeCompare(String(b.roomNumber), "th", { numeric: true }))[0];
            if (first && first._id !== roomId) update({ room: first._id });
        }
    }, [rooms.length, floor]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <div style={{ padding: "clamp(12px, 3vw, 32px)" }}>
            <PageHeader
                icon={<HistoryOutlined />}
                title="ประวัติห้อง"
                subtitle="ผู้เช่า ค่าเช่า และเลขมิเตอร์ของแต่ละห้องย้อนหลังรายเดือน"
            />
            {error ? (
                <Alert type="error" showIcon message={error.message || "โหลดรายการห้องไม่สำเร็จ"} />
            ) : isLoading ? (
                <Skeleton active />
            ) : (
                <Card>
                    {floors.length > 1 && (
                        <div style={{ overflowX: "auto", marginBottom: 16 }}>
                            <Segmented
                                block
                                value={floor}
                                onChange={(v) => {
                                    sessionStorage.setItem("rh-floor", v);
                                    update({ floor: v === "all" ? "" : v });
                                }}
                                options={[{ value: "all", label: "ทุกชั้น" }, ...floors.map((f) => ({ value: String(f), label: `ชั้น ${f}` }))]}
                            />
                        </div>
                    )}
                    <RoomHistoryView rooms={floorRooms} roomId={roomId} onRoomChange={(id) => update({ room: id })} />
                </Card>
            )}
        </div>
    );
}
