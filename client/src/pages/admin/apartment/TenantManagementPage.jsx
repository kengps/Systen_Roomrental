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
import { useNavigate } from "react-router-dom";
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

dayjs.locale("th");
dayjs.extend(relativeTime);

const PAGE_SIZE_OPTIONS = [10, 20, 50];
const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";

const theme = {
    token: {
        colorPrimary: "#4F46E5",
        borderRadius: 12,
        fontFamily: FONT,
        controlHeight: 40,
    },
};

const TenantManagementPage = () => {
    const [filterStatus, setFilterStatus] = useState("renting");
    const [searchQuery, setSearchQuery] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]);
    const [addDrawerVisible, setAddDrawerVisible] = useState(false);
    const [editDrawerVisible, setEditDrawerVisible] = useState(false);
    const [selectedTenant, setSelectedTenant] = useState(null);
    const [floorFilter, setFloorFilter] = useState(
        () => sessionStorage.getItem("tm-floor") || "all"
    );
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
        queryFn: () =>
            getTenants(profileId, { apartmentId: currentApartmentId, limit: 100 }),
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

    const handleUpdateBasicInfo = async () => {
        try {
            await refetchTenants();
            message.success("อัปเดตข้อมูลผู้เช่าสำเร็จ!");
        } catch {
            message.error("เกิดข้อผิดพลาด");
        }
    };

    const filteredTenants = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return tenants
            .filter((t) => {
                if (t.tenancyStatus !== filterStatus) return false;
                if (floorFilter !== "all" && String(t.room?.floor ?? "") !== floorFilter) {
                    return false;
                }
                if (!q) return true;
                const fullName = `${t.prefix || ""} ${t.firstName || ""} ${
                    t.lastName || ""
                }`.toLowerCase();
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

    const floors = [
        ...new Set(
            rooms
                .map((r) => r.floor)
                .filter((f) => f !== undefined && f !== null && f !== "")
        ),
    ].sort((a, b) => Number(a) - Number(b));

    const onFloor = (floor) =>
        floorFilter === "all" || String(floor ?? "") === floorFilter;
    const floorTenants = tenants.filter((t) => onFloor(t.room?.floor));
    const rentingCount = floorTenants.filter(
        (t) => t.tenancyStatus === "renting"
    ).length;
    const movedCount = floorTenants.filter(
        (t) => t.tenancyStatus === "moved"
    ).length;
    const vacantRoomsCount = rooms.filter(
        (r) =>
            onFloor(r.floor) &&
            !r.isOccupied &&
            r.status !== "occupied" &&
            r.status !== "unavailable"
    ).length;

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
                <span className="inline-flex items-center gap-1.5 font-semibold">
                    <span>กำลังเช่า</span>
                    <span className="font-bold text-[#3730A3]">{rentingCount}</span>
                </span>
            ),
        },
        {
            value: "moved",
            label: (
                <span className="inline-flex items-center gap-1.5 font-semibold">
                    <span>ย้ายออก</span>
                    <span className="font-bold text-[#3730A3]">{movedCount}</span>
                </span>
            ),
        },
    ];

    return (
        <ConfigProvider theme={theme}>
            <div
                style={{ fontFamily: FONT }}
                className="min-h-screen w-full overflow-x-hidden bg-[#F4F5F9] px-3 pt-3 pb-24 text-[#0F172A] sm:px-6 sm:pt-6 sm:pb-14 lg:px-8 lg:pt-8"
            >
                <div className="flex w-full flex-col gap-3.5 sm:gap-5">
                    {/* Banner */}
                    <header className="flex flex-col gap-3.5 rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#192440] p-4 shadow-[0_10px_25px_-10px_rgba(15,23,42,0.25)] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:rounded-[20px] sm:px-7 sm:py-6">
                        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                            <div
                                aria-hidden="true"
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-300/25 bg-indigo-300/15 text-xl text-[#A5B4FC] sm:h-[52px] sm:w-[52px] sm:rounded-[14px] sm:text-2xl"
                            >
                                <TeamOutlined />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h1 className="m-0 text-lg font-bold leading-snug text-white sm:text-2xl">
                                    จัดการข้อมูลผู้เช่า
                                </h1>
                                <p className="mt-0.5 mb-0 text-[13px] leading-snug text-[#A5B0C6] sm:mt-1 sm:text-sm">
                                    จัดการข้อมูลผู้เช่า สถานะการเช่า และบริการเพิ่มเติมรายห้อง
                                </p>
                            </div>
                        </div>

                        <Button
                            type="primary"
                            icon={<UserAddOutlined />}
                            onClick={() => setAddDrawerVisible(true)}
                            className="!h-10 !w-full !shrink-0 !rounded-xl !border-none !bg-[#4F46E5] !px-5 !text-sm !font-semibold !text-white !shadow-[0_4px_12px_rgba(79,70,229,0.28)] hover:!bg-[#4338CA] sm:!h-11 sm:!w-auto"
                        >
                            <span className="sm:hidden">เพิ่มผู้เช่า</span>
                            <span className="hidden sm:inline">เพิ่มผู้เช่าใหม่</span>
                        </Button>
                    </header>

                    {/* Summary KPI Cards */}
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3">
                        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E6E8F0] bg-white px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-4">
                            <div className="min-w-0">
                                <div className="truncate text-xs font-medium text-[#5B6478] sm:text-[13px]">
                                    ผู้เช่ากำลังเช่าอยู่
                                </div>
                                <div className="mt-0.5 text-xl font-bold leading-tight text-[#166534] sm:text-[26px]">
                                    {rentingCount}
                                </div>
                            </div>
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-base text-[#166534] sm:h-11 sm:w-11 sm:text-xl">
                                <UserOutlined />
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E6E8F0] bg-white px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-4">
                            <div className="min-w-0">
                                <div className="truncate text-xs font-medium text-[#5B6478] sm:text-[13px]">
                                    ประวัติย้ายออก
                                </div>
                                <div className="mt-0.5 text-xl font-bold leading-tight text-[#0F172A] sm:text-[26px]">
                                    {movedCount}
                                </div>
                            </div>
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF0FF] text-base text-[#4F46E5] sm:h-11 sm:w-11 sm:text-xl">
                                <UserDeleteOutlined />
                            </div>
                        </div>

                        <div className="col-span-2 flex items-center justify-between gap-2 rounded-2xl border border-[#E6E8F0] bg-white px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-4 lg:col-span-1">
                            <div className="min-w-0">
                                <div className="truncate text-xs font-medium text-[#5B6478] sm:text-[13px]">
                                    ห้องทั้งหมดในระบบ
                                </div>
                                <div className="mt-0.5 flex items-baseline gap-2 text-xl font-bold leading-tight text-[#0F172A] sm:text-[26px]">
                                    <span>{rooms.length}</span>
                                    {vacantRoomsCount > 0 && (
                                        <span className="text-xs font-semibold text-[#5B6478]">
                                            (ว่าง {vacantRoomsCount})
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-base text-[#0284C7] sm:h-11 sm:w-11 sm:text-xl">
                                <HomeOutlined />
                            </div>
                        </div>
                    </div>

                    {/* Main Tenant List Section */}
                    <section className="rounded-2xl border border-[#E6E8F0] bg-white p-3.5 sm:rounded-[20px] sm:p-6">
                        <div className="mb-3.5 flex items-center justify-between gap-2 sm:mb-4">
                            <h2 className="m-0 flex items-center gap-2.5 text-[15px] font-bold text-[#0F172A] sm:gap-3 sm:text-[17px]">
                                <span
                                    aria-hidden="true"
                                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF0FF] text-base text-[#4F46E5] sm:h-[38px] sm:w-[38px] sm:rounded-[10px] sm:text-[17px]"
                                >
                                    <UserOutlined />
                                </span>
                                <span>รายชื่อผู้เช่า ({filteredTenants.length} คน)</span>
                            </h2>
                        </div>

                        {/* Toolbar */}
                        <div className="mb-4 flex flex-col gap-2.5 rounded-2xl border border-[#E6E8F0] bg-[#F7F8FC] p-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:rounded-[14px] sm:p-3">
                            <Input
                                allowClear
                                prefix={<SearchOutlined className="text-[#5B6478]" />}
                                placeholder="ค้นหาชื่อผู้เช่า หรือเลขห้อง..."
                                value={searchQuery}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="!w-full sm:!max-w-[300px] sm:!flex-1 lg:!max-w-[340px]"
                            />

                            <div className="flex w-full items-center gap-2 sm:w-auto">
                                <Segmented
                                    value={filterStatus}
                                    onChange={(value) => {
                                        setFilterStatus(value);
                                        setCurrentPage(1);
                                    }}
                                    options={statusOptions}
                                    aria-label="กรองสถานะผู้เช่า"
                                    className="!flex-1 sm:!flex-initial [&_.ant-segmented-group]:!flex [&_.ant-segmented-item]:!flex-1 [&_.ant-segmented-item-label]:!min-h-[34px] [&_.ant-segmented-item-label]:!leading-[34px] [&_.ant-segmented-item-label]:!px-2.5 sm:[&_.ant-segmented-item-label]:!px-3"
                                />

                                <Select
                                    value={floorFilter}
                                    onChange={(v) => {
                                        setFloorFilter(v);
                                        sessionStorage.setItem("tm-floor", v);
                                        setCurrentPage(1);
                                    }}
                                    aria-label="กรองตามชั้น"
                                    className="!w-28 !shrink-0 sm:!w-32"
                                    options={[
                                        { value: "all", label: "ทุกชั้น" },
                                        ...floors.map((f) => ({
                                            value: String(f),
                                            label: `ชั้น ${f}`,
                                        })),
                                    ]}
                                />
                            </div>
                        </div>

                        {isLoading ? (
                            <Skeleton active paragraph={{ rows: 4 }} />
                        ) : filteredTenants.length === 0 ? (
                            <div className="px-4 py-10 text-center text-[13px] text-[#5B6478] sm:text-sm">
                                {searchQuery
                                    ? `ไม่พบรายชื่อผู้เช่าที่ตรงกับ "${searchQuery}"`
                                    : "ไม่มีรายชื่อผู้เช่าในสถานะนี้"}
                            </div>
                        ) : (
                            <>
                                <div className="flex flex-col gap-2.5">
                                    {paginatedTenants.map((item, index) => {
                                        const fullName = `${item.prefix || ""} ${
                                            item.firstName || ""
                                        } ${item.lastName || ""}`.trim();
                                        const initial = (
                                            item.firstName ||
                                            item.prefix ||
                                            "U"
                                        ).slice(0, 1);
                                        const isRenting = item.tenancyStatus === "renting";
                                        const activeServicesCount = Array.isArray(
                                            item.serviceUsages
                                        )
                                            ? item.serviceUsages.length
                                            : 0;

                                        return (
                                            <div
                                                key={item._id ?? index}
                                                className="flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border border-[#E6E8F0] bg-[#F7F8FC] p-3 transition-all duration-150 hover:border-[#C7CCF5] hover:bg-white hover:shadow-[0_6px_18px_-8px_rgba(15,23,42,0.08)] sm:flex-row sm:items-center sm:gap-3.5 sm:px-4 sm:py-3.5"
                                            >
                                                <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                                                    <div
                                                        aria-hidden="true"
                                                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF0FF] text-[15px] font-bold text-[#3730A3] sm:h-11 sm:w-11 sm:text-base"
                                                    >
                                                        {initial}
                                                    </div>

                                                    <div className="min-w-0 flex-1">
                                                        <div className="truncate text-[15px] font-bold text-[#0F172A] sm:text-[15.5px]">
                                                            {fullName}
                                                        </div>
                                                        <div className="mt-1 flex flex-wrap items-center gap-1.5 sm:gap-2">
                                                            <span className="text-xs font-medium text-[#5B6478] sm:text-[13.5px]">
                                                                {`ชั้น ${
                                                                    item.room?.floor ?? "-"
                                                                }, ห้อง ${
                                                                    item.room?.roomNumber ?? "-"
                                                                }`}
                                                            </span>
                                                            <span
                                                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:text-xs ${
                                                                    isRenting
                                                                        ? "bg-[#DCFCE7] text-[#166534]"
                                                                        : "border border-[#E6E8F0] bg-white text-[#5B6478]"
                                                                }`}
                                                            >
                                                                {isRenting ? "กำลังเช่า" : "ย้ายออก"}
                                                            </span>
                                                            {activeServicesCount > 0 && (
                                                                <Tag className="!m-0 !rounded-full !border !border-[#C7CCF5] !bg-[#EEF0FF] !px-2 !py-0 !text-[11px] !font-semibold !text-[#3730A3]">
                                                                    บริการเสริม {activeServicesCount}{" "}
                                                                    รายการ
                                                                </Tag>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex w-full shrink-0 items-center justify-end gap-2 border-t border-[#E6E8F0]/80 pt-2 sm:w-auto sm:border-t-0 sm:pt-0">
                                                    <Button
                                                        type="text"
                                                        icon={<HistoryOutlined />}
                                                        onClick={() =>
                                                            openRoomHistory(item.room?._id)
                                                        }
                                                        disabled={!item.room?._id}
                                                        title={`ประวัติห้อง ${
                                                            item.room?.roomNumber ?? ""
                                                        }`}
                                                        aria-label={`ประวัติห้อง ${
                                                            item.room?.roomNumber ?? ""
                                                        }`}
                                                        className="!h-9 !w-9 !rounded-xl !text-[#5B6478] hover:!bg-[#EEF0FF] hover:!text-[#3730A3]"
                                                    />
                                                    <Button
                                                        icon={<RightOutlined />}
                                                        iconPosition="end"
                                                        onClick={() => handleViewDetails(item)}
                                                        aria-label={`ดูรายละเอียด ${fullName}`}
                                                        className="!h-9 !rounded-xl !border-[#C7CCF5] !bg-[#EEF0FF] !px-3.5 !text-[13px] !font-semibold !text-[#3730A3] hover:!border-[#C7CCF5] hover:!bg-[#E0E4FF] hover:!text-[#3730A3]"
                                                    >
                                                        <span className="sm:hidden">ดู</span>
                                                        <span className="hidden sm:inline">
                                                            ดูรายละเอียด
                                                        </span>
                                                    </Button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="mt-5 flex justify-center sm:justify-end">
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
                    width="min(980px, calc(100vw - 16px))"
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