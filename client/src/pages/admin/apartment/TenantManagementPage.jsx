import {
    HistoryOutlined,
    HomeOutlined,
    RightOutlined,
    SearchOutlined,
    TeamOutlined,
    UserAddOutlined,
    UserDeleteOutlined,
    UserOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import {
    Button,
    ConfigProvider,
    Empty,
    Input,
    message,
    Modal,
    Pagination,
    Segmented,
    Select,
    Skeleton,
    Tag,
} from "antd";
import dayjs from "dayjs";
import "dayjs/locale/th";
import relativeTime from "dayjs/plugin/relativeTime";
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
    addServiceUsageTenant,
    deleteServiceUsage,
    getServices,
    getTenants,
} from "../../../service/api/apartment";
import {
    createTenant,
    getRoom,
    updateTenancyStatus,
} from "../../../service/api/rooms";
import persistMiddleware from "../../../service/zustand/middleware/persistMiddleware";
import AddTenantForm from "./components/AddTenantForm.jsx";
import EditTenantForm from "./components/EditTanantForm.jsx";
import { useNavigate } from "react-router-dom";

dayjs.locale("th");
dayjs.extend(relativeTime);

const PAGE_SIZE_OPTIONS = [10, 20, 50];

/* ---------- Design tokens ---------- */
const C = {
    ink: "#0F172A",
    raised: "#1E2A4A",
    page: "#F4F5F9",
    card: "#FFFFFF",
    line: "#E6E8F0",
    muted: "#5B6478",
    sunken: "#F7F8FC",
    primary: "#4F46E5",
    primaryDeep: "#4338CA",
    primarySoft: "#EEF0FF",
    primarySoftLine: "#C7CCF5",
    primarySoftText: "#3730A3",
    okBg: "#DCFCE7",
    okFg: "#166534",
    onDarkMuted: "#A5B0C6",
    onDarkIcon: "#A5B4FC",
};

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";

const theme = {
    token: {
        colorPrimary: C.primary,
        borderRadius: 12,
        fontFamily: FONT,
        controlHeight: 42,
    },
};

const css = `
.tm-root {
    background: ${C.page}; min-height: 100vh;
    padding: clamp(12px, 3vw, 32px) clamp(12px, 3vw, 32px) 56px; font-family: ${FONT}; color: ${C.ink}; box-sizing: border-box;
}
.tm-wrap { width: 100%; display: flex; flex-direction: column; gap: 20px; }

/* Banner */
.tm-banner {
    background: linear-gradient(135deg, ${C.ink} 0%, #192440 100%);
    border-radius: 20px; padding: 24px 28px;
    display: flex; align-items: center; gap: 16px; flex-wrap: wrap;
    box-shadow: 0 10px 25px -10px rgba(15, 23, 42, 0.25);
}
.tm-banner-icon {
    width: 52px; height: 52px; border-radius: 14px;
    background: rgba(165, 180, 252, 0.14); border: 1px solid rgba(165, 180, 252, 0.24);
    color: ${C.onDarkIcon}; display: flex; align-items: center; justify-content: center;
    font-size: 24px; flex-shrink: 0;
}
.tm-banner-text { flex: 1 1 240px; min-width: 0; }
.tm-banner h1 { margin: 0; font-size: 24px; font-weight: 700; color: #fff; line-height: 1.3; }
.tm-banner p { margin: 4px 0 0; font-size: 14px; color: ${C.onDarkMuted}; }

.tm-btn.ant-btn {
    background: ${C.primary}; color: #fff; font-weight: 600; border: none;
    border-radius: 12px; height: 44px; padding: 0 22px;
    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.28);
}
.tm-btn.ant-btn:hover { background: ${C.primaryDeep} !important; color: #fff !important; }
.tm-btn-short { display: none; }

/* Stats Grid */
.tm-stats {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px;
}
.tm-stat {
    background: ${C.card}; border: 1px solid ${C.line}; border-radius: 16px;
    padding: 16px 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.tm-stat-label { font-size: 13px; color: ${C.muted}; font-weight: 500; margin-bottom: 4px; }
.tm-stat-val { font-size: 24px; font-weight: 700; color: ${C.ink}; line-height: 1.1; }
.tm-stat-icon {
    width: 42px; height: 42px; border-radius: 12px;
    display: flex; align-items: center; justify-content: center; font-size: 20px; flex: none;
}

/* Section */
.tm-section {
    background: ${C.card}; border: 1px solid ${C.line}; border-radius: 20px; padding: 24px;
}
.tm-section-head {
    display: flex; align-items: center; justify-content: space-between;
    gap: 12px; flex-wrap: wrap; margin-bottom: 16px;
}
.tm-section-title {
    display: flex; align-items: center; gap: 12px; margin: 0;
    font-size: 17px; font-weight: 700; color: ${C.ink};
}
.tm-section-icon {
    width: 38px; height: 38px; border-radius: 10px;
    background: ${C.primarySoft}; color: ${C.primary};
    display: flex; align-items: center; justify-content: center; font-size: 17px;
}
.tm-count { font-weight: 700; margin-left: 6px; color: ${C.primarySoftText}; }

.tm-toolbar {
    display: flex; align-items: center; justify-content: space-between;
    gap: 12px; flex-wrap: wrap;
    background: ${C.sunken}; border: 1px solid ${C.line};
    border-radius: 14px; padding: 12px; margin-bottom: 16px;
}
.tm-search { max-width: 340px; flex: 1 1 220px; }

/* Tenant Rows */
.tm-list { display: flex; flex-direction: column; gap: 10px; }
.tm-row {
    display: flex; align-items: center; gap: 14px;
    background: ${C.sunken}; border: 1px solid ${C.line}; border-radius: 16px; padding: 14px 16px;
    transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease, background 0.15s ease;
}
.tm-row:hover {
    background: ${C.card}; border-color: ${C.primarySoftLine};
    box-shadow: 0 6px 18px -8px rgba(15, 23, 42, 0.08);
    transform: translateY(-1px);
}
.tm-avatar {
    width: 44px; height: 44px; border-radius: 12px; flex-shrink: 0;
    background: ${C.primarySoft}; color: ${C.primaryDeep};
    display: flex; align-items: center; justify-content: center;
    font-size: 16px; font-weight: 700;
}
.tm-info { flex: 1; min-width: 0; }
.tm-name {
    font-size: 15.5px; font-weight: 700; color: ${C.ink};
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.tm-room { margin-top: 5px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.tm-room-text { font-size: 13.5px; color: ${C.muted}; font-weight: 500; }
.tm-pill {
    border-radius: 999px; padding: 2px 10px; font-size: 12px; font-weight: 600;
    background: ${C.okBg}; color: ${C.okFg};
}
.tm-pill.moved { background: ${C.card}; color: ${C.muted}; border: 1px solid ${C.line}; }

.tm-detail.ant-btn {
    background: ${C.primarySoft}; border: 1px solid ${C.primarySoftLine};
    color: ${C.primarySoftText}; font-weight: 600; border-radius: 12px; flex-shrink: 0;
}
.tm-detail.ant-btn:hover {
    background: #E0E4FF !important; color: ${C.primarySoftText} !important;
    border-color: ${C.primarySoftLine} !important;
}
.tm-detail-short { display: none; }

.tm-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

.tm-seg { font-family: ${FONT}; }
.tm-seg .ant-segmented-item-label { min-height: 34px; line-height: 34px; font-weight: 600; }

.tm-pagination { display: flex; justify-content: flex-end; margin-top: 20px; }
.tm-pagination .ant-pagination-total-text { color: ${C.muted}; font-size: 13.5px; }

.tm-empty { text-align: center; padding: 40px 16px; color: ${C.muted}; font-size: 14px; }

.tm-root button:focus-visible, .tm-root .ant-btn:focus-visible,
.tm-root .ant-segmented-item-input:focus-visible + .ant-segmented-item-label {
    outline: 3px solid ${C.primary}; outline-offset: 2px;
}

.tm-modal { max-width: calc(100vw - 16px); }

@media (max-width: 768px) {
    .tm-root { padding: 14px 12px 40px; }
    .tm-stats { grid-template-columns: repeat(2, 1fr); }
    .tm-banner { padding: 20px; border-radius: 16px; }
    .tm-banner h1 { font-size: 20px; }
    .tm-banner .tm-btn { width: 100%; }
    .tm-btn-full { display: none; }
    .tm-btn-short { display: inline; }
    .tm-section { padding: 16px; border-radius: 16px; }
    .tm-toolbar .ant-segmented { width: 100%; }
    .tm-toolbar .ant-segmented-group { display: flex; }
    .tm-toolbar .ant-segmented-item { flex: 1; text-align: center; }
    .tm-search { max-width: 100%; width: 100%; }
    .tm-row { padding: 12px; gap: 10px; flex-wrap: wrap; }
    .tm-actions { width: 100%; justify-content: flex-end; border-top: 1px solid ${C.line}; padding-top: 10px; margin-top: 2px; }
    .tm-detail-full { display: none; }
    .tm-detail-short { display: inline; }
    .tm-pagination { justify-content: center; }
}
@media (max-width: 420px) {
    .tm-stats { grid-template-columns: 1fr; }
}
`;

const TenantManagementPage = () => {
    const [filterStatus, setFilterStatus] = useState("renting");
    const [searchQuery, setSearchQuery] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]);
    const [addDrawerVisible, setAddDrawerVisible] = useState(false);
    const [editDrawerVisible, setEditDrawerVisible] = useState(false);
    const [selectedTenant, setSelectedTenant] = useState(null);
    const [floorFilter, setFloorFilter] = useState(() => sessionStorage.getItem("tm-floor") || "all");
    const navigate = useNavigate();

    const { user, currentApartmentId } = persistMiddleware();
    const authtoken = user?.token;
    const profileId = user?.userPayLoad?.user?.id;

    const { data: roomData, isLoading: isLoadingRooms } = useQuery({
        queryKey: ["listRoom", profileId, currentApartmentId],
        queryFn: () => getRoom(profileId, currentApartmentId),
        enabled: !!profileId,
    });

    const {
        data: tenantData,
        isLoading: isLoadingTenants,
        refetch: refetchTenants,
    } = useQuery({
        queryKey: ["listTenant", profileId, currentApartmentId],
        queryFn: () => getTenants(profileId, { apartmentId: currentApartmentId, limit: 100 }),
        enabled: !!profileId,
    });

    const { data: servicesData } = useQuery({
        queryKey: ["listServices", profileId, currentApartmentId],
        queryFn: () => getServices(profileId, currentApartmentId),
        enabled: !!profileId,
    });

    const rooms = roomData?.result || [];
    const tenants = tenantData?.result?.result || [];

    const handleAddNewTenant = async (values) => {
        const newTenantPayload = {
            profileId: profileId,
            apartmentId: currentApartmentId,
            ...values,
            moveInDate: dayjs(values.moveInDate).format("YYYY-MM-DD"),
            tenancyStatus: "renting",
            moveOutDate: null,
        };
        await createTenant(newTenantPayload, authtoken);
        toast.success("เพิ่มข้อมูลผู้เช่าใหม่สำเร็จ");
        refetchTenants();
        setAddDrawerVisible(false);
    };

    const handleViewDetails = (tenant) => {
        setSelectedTenant(tenant);
        setEditDrawerVisible(true);
    };

    const handleUpdateTenant = async (tenantId, updatedValues) => {
        try {
            const value = {
                tenantId,
                ...updatedValues,
            };
            await updateTenancyStatus(value);
            message.success("อัปเดตสถานะสำเร็จ");
            refetchTenants();
            setEditDrawerVisible(false);
        } catch (error) {
            console.error("Failed to update tenant status", error);
            message.error("เกิดข้อผิดพลาดในการอัปเดต");
        }
    };

    const handleUpdateTenantServices = async (tenantId, serviceUsageId, action) => {
        if (action === "add") {
            const value = {
                newServiceIds: serviceUsageId,
            };
            await addServiceUsageTenant(tenantId, value);
        } else if (action === "delete") {
            const value = {
                tenantId,
                serviceUsageId,
            };
            await deleteServiceUsage(value);
        } else {
            message.info("ไม่พบ actions");
        }

        message.success("อัปเดตบริการเพิ่มเติมสำเร็จ");
        refetchTenants();
    };

    const handleUpdateBasicInfo = async (tenantId, updatedData) => {
        try {
            await refetchTenants();
            message.success("อัปเดตข้อมูลผู้เช่าสำเร็จ!");
        } catch (error) {
            message.error("เกิดข้อผิดพลาด");
        }
    };

    const filteredTenants = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return tenants
            .filter((t) => {
                if (t.tenancyStatus !== filterStatus) return false;
                if (floorFilter !== "all" && String(t.room?.floor ?? "") !== floorFilter) return false;
                if (!q) return true;
                const fullName = `${t.prefix || ""} ${t.firstName || ""} ${t.lastName || ""}`.toLowerCase();
                const roomNo = String(t.room?.roomNumber || "").toLowerCase();
                const floorNo = String(t.room?.floor || "").toLowerCase();
                return fullName.includes(q) || roomNo.includes(q) || floorNo.includes(q);
            })
            .sort((a, b) => {
                if (a.room?.floor !== b.room?.floor) {
                    return (a.room?.floor || 0) - (b.room?.floor || 0);
                }
                const roomA = Number(a.room?.roomNumber) || 0;
                const roomB = Number(b.room?.roomNumber) || 0;
                return roomA - roomB;
            });
    }, [tenants, filterStatus, searchQuery, floorFilter]);

    const paginatedTenants = filteredTenants.slice(
        (currentPage - 1) * pageSize,
        currentPage * pageSize
    );

    useEffect(() => {
        if (selectedTenant && tenantData) {
            const updatedTenant = tenants.find((t) => t._id === selectedTenant._id);
            if (updatedTenant) {
                setSelectedTenant(updatedTenant);
            }
        }
    }, [tenantData]);

    useEffect(() => {
        const maxPage = Math.max(1, Math.ceil(filteredTenants.length / pageSize));
        if (currentPage > maxPage) setCurrentPage(maxPage);
    }, [filteredTenants.length, pageSize, currentPage]);

    const floors = [...new Set(rooms.map((r) => r.floor).filter((f) => f !== undefined && f !== null && f !== ""))]
        .sort((a, b) => Number(a) - Number(b));
    const onFloor = (floor) => floorFilter === "all" || String(floor ?? "") === floorFilter;
    const floorTenants = tenants.filter((t) => onFloor(t.room?.floor));
    const rentingCount = floorTenants.filter((t) => t.tenancyStatus === "renting").length;
    const movedCount = floorTenants.filter((t) => t.tenancyStatus === "moved").length;
    const vacantRoomsCount = rooms.filter((r) => onFloor(r.floor) && !r.isOccupied && r.status !== "occupied" && r.status !== "unavailable").length;
    const openRoomHistory = (roomId) => {
        const p = new URLSearchParams();
        if (roomId) p.set("room", roomId);
        if (floorFilter !== "all") p.set("floor", floorFilter);
        navigate(`/apartment/roomHistory${p.toString() ? `?${p}` : ""}`);
    };
    const isLoading = isLoadingTenants || isLoadingRooms;

    const statusOptions = [
        {
            value: "renting",
            label: (
                <span>
                    กำลังเช่า<span className="tm-count">{rentingCount}</span>
                </span>
            ),
        },
        {
            value: "moved",
            label: (
                <span>
                    ย้ายออก<span className="tm-count">{movedCount}</span>
                </span>
            ),
        },
    ];

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>
            <div className="tm-root">
                <div className="tm-wrap">
                    <header className="tm-banner">
                        <div className="tm-banner-icon" aria-hidden="true">
                            <TeamOutlined />
                        </div>
                        <div className="tm-banner-text">
                            <h1>จัดการข้อมูลผู้เช่า</h1>
                            <p>จัดการข้อมูลผู้เช่า สถานะการเช่า และบริการเพิ่มเติมรายห้อง</p>
                        </div>
                        <Button
                            type="primary"
                            className="tm-btn"
                            icon={<UserAddOutlined />}
                            onClick={() => setAddDrawerVisible(true)}
                        >
                            <span className="tm-btn-full">เพิ่มผู้เช่าใหม่</span>
                            <span className="tm-btn-short">เพิ่มผู้เช่า</span>
                        </Button>
                    </header>

                    {/* Summary KPI Cards */}
                    <div className="tm-stats">
                        <div className="tm-stat">
                            <div>
                                <div className="tm-stat-label">ผู้เช่ากำลังเช่าอยู่</div>
                                <div className="tm-stat-val" style={{ color: C.okFg }}>
                                    {rentingCount}
                                </div>
                            </div>
                            <div
                                className="tm-stat-icon"
                                style={{ background: C.okBg, color: C.okFg }}
                            >
                                <UserOutlined />
                            </div>
                        </div>
                        <div className="tm-stat">
                            <div>
                                <div className="tm-stat-label">ประวัติย้ายออก</div>
                                <div className="tm-stat-val">{movedCount}</div>
                            </div>
                            <div
                                className="tm-stat-icon"
                                style={{ background: C.primarySoft, color: C.primary }}
                            >
                                <UserDeleteOutlined />
                            </div>
                        </div>
                        <div className="tm-stat">
                            <div>
                                <div className="tm-stat-label">ห้องทั้งหมดในระบบ</div>
                                <div className="tm-stat-val">
                                    {rooms.length}
                                    {vacantRoomsCount > 0 && (
                                        <span
                                            style={{
                                                fontSize: 12,
                                                fontWeight: 600,
                                                color: C.muted,
                                                marginLeft: 8,
                                            }}
                                        >
                                            (ว่าง {vacantRoomsCount})
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div
                                className="tm-stat-icon"
                                style={{ background: "#E0F2FE", color: "#0284C7" }}
                            >
                                <HomeOutlined />
                            </div>
                        </div>
                    </div>

                    <section className="tm-section">
                        <div className="tm-section-head">
                            <h2 className="tm-section-title">
                                <span className="tm-section-icon" aria-hidden="true">
                                    <UserOutlined />
                                </span>
                                รายชื่อผู้เช่า ({filteredTenants.length} คน)
                            </h2>
                        </div>

                        <div className="tm-toolbar">
                            <Input
                                allowClear
                                className="tm-search"
                                prefix={<SearchOutlined style={{ color: C.muted }} />}
                                placeholder="ค้นหาชื่อผู้เช่า หรือเลขห้อง..."
                                value={searchQuery}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setCurrentPage(1);
                                }}
                            />
                            <Segmented
                                className="tm-seg"
                                value={filterStatus}
                                onChange={(value) => {
                                    setFilterStatus(value);
                                    setCurrentPage(1);
                                }}
                                options={statusOptions}
                                aria-label="กรองสถานะผู้เช่า"
                            />
                            <Select
                                value={floorFilter}
                                onChange={(v) => {
                                    setFloorFilter(v);
                                    sessionStorage.setItem("tm-floor", v);
                                    setCurrentPage(1);
                                }}
                                style={{ minWidth: 130 }}
                                aria-label="กรองตามชั้น"
                                options={[
                                    { value: "all", label: "ทุกชั้น" },
                                    ...floors.map((f) => ({ value: String(f), label: `ชั้น ${f}` })),
                                ]}
                            />
                        </div>

                        {isLoading ? (
                            <Skeleton active paragraph={{ rows: 4 }} />
                        ) : filteredTenants.length === 0 ? (
                            <div className="tm-empty">
                                {searchQuery
                                    ? `ไม่พบรายชื่อผู้เช่าที่ตรงกับ "${searchQuery}"`
                                    : "ไม่มีรายชื่อผู้เช่าในสถานะนี้"}
                            </div>
                        ) : (
                            <>
                                <div className="tm-list">
                                    {paginatedTenants.map((item, index) => {
                                        const fullName = `${item.prefix || ""} ${item.firstName || ""} ${
                                            item.lastName || ""
                                        }`.trim();
                                        const initial = (item.firstName || item.prefix || "U").slice(
                                            0,
                                            1
                                        );
                                        const isRenting = item.tenancyStatus === "renting";
                                        const activeServicesCount = Array.isArray(item.serviceUsages)
                                            ? item.serviceUsages.length
                                            : 0;

                                        return (
                                            <div className="tm-row" key={item._id ?? index}>
                                                <div className="tm-avatar" aria-hidden="true">
                                                    {initial}
                                                </div>
                                                <div className="tm-info">
                                                    <div className="tm-name">{fullName}</div>
                                                    <div className="tm-room">
                                                        <span className="tm-room-text">
                                                            {`ชั้น ${item.room?.floor ?? "-"}, ห้อง ${
                                                                item.room?.roomNumber ?? "-"
                                                            }`}
                                                        </span>
                                                        <span
                                                            className={`tm-pill${
                                                                isRenting ? "" : " moved"
                                                            }`}
                                                        >
                                                            {isRenting ? "กำลังเช่า" : "ย้ายออก"}
                                                        </span>
                                                        {activeServicesCount > 0 && (
                                                            <Tag
                                                                style={{
                                                                    margin: 0,
                                                                    borderRadius: 999,
                                                                    background: C.primarySoft,
                                                                    color: C.primarySoftText,
                                                                    border: `1px solid ${C.primarySoftLine}`,
                                                                    fontWeight: 600,
                                                                }}
                                                            >
                                                                บริการเสริม {activeServicesCount} รายการ
                                                            </Tag>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="tm-actions">
                                                    <Button
                                                        type="text"
                                                        icon={<HistoryOutlined />}
                                                        onClick={() => openRoomHistory(item.room?._id)}
                                                        disabled={!item.room?._id}
                                                        title={`ประวัติห้อง ${item.room?.roomNumber ?? ""}`}
                                                        aria-label={`ประวัติห้อง ${item.room?.roomNumber ?? ""}`}
                                                    />
                                                    <Button
                                                        className="tm-detail"
                                                        icon={<RightOutlined />}
                                                        iconPosition="end"
                                                        onClick={() => handleViewDetails(item)}
                                                        aria-label={`ดูรายละเอียด ${fullName}`}
                                                    >
                                                        <span className="tm-detail-full">ดูรายละเอียด</span>
                                                        <span className="tm-detail-short">ดู</span>
                                                    </Button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="tm-pagination">
                                    <Pagination
                                        current={currentPage}
                                        pageSize={pageSize}
                                        total={filteredTenants.length}
                                        onChange={(page, size) => {
                                            setCurrentPage(page);
                                            setPageSize(size);
                                        }}
                                        pageSizeOptions={PAGE_SIZE_OPTIONS}
                                        showSizeChanger
                                        showTotal={(total, range) =>
                                            `${range[0]}-${range[1]} จาก ${total} คน`
                                        }
                                        responsive
                                    />
                                </div>
                            </>
                        )}
                    </section>
                </div>

                <Modal
                    title="เพิ่มข้อมูลผู้เช่าใหม่"
                    open={addDrawerVisible}
                    onCancel={() => setAddDrawerVisible(false)}
                    footer={null}
                    width={980}
                    className="tm-modal"
                    style={{ top: 24 }}
                    styles={{
                        body: {
                            paddingBottom: 0,
                            maxHeight: "calc(100vh - 160px)",
                            overflowY: "auto",
                        },
                    }}
                    destroyOnClose
                >
                    {rooms.length > 0 ? (
                        <AddTenantForm
                            onFinish={handleAddNewTenant}
                            onCancel={() => setAddDrawerVisible(false)}
                            rooms={rooms}
                        />
                    ) : (
                        <Empty description="ไม่สามารถเพิ่มผู้เช่าได้ เนื่องจากไม่มีห้องว่าง" />
                    )}
                </Modal>

                <EditTenantForm
                    tenant={selectedTenant}
                    open={editDrawerVisible}
                    onClose={() => setEditDrawerVisible(false)}
                    onUpdate={handleUpdateTenant}
                    onUpdateServices={handleUpdateTenantServices}
                    servicesData={servicesData?.result || []}
                    onUpdateBasicInfo={handleUpdateBasicInfo}
                    rooms={rooms}
                />
            </div>
        </ConfigProvider>
    );
};

export default TenantManagementPage;