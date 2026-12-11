import {
    AppstoreAddOutlined,
    CalendarOutlined,
    CarOutlined,
    CheckCircleOutlined,
    ClearOutlined,
    CloseCircleOutlined,
    DeleteOutlined,
    EditOutlined,
    PlusOutlined,
    SearchOutlined,
    SettingOutlined,
    TagsOutlined,
    WifiOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
    Button,
    ConfigProvider,
    Empty,
    Form,
    Input,
    message,
    Modal,
    Popconfirm,
    Segmented,
    Select,
    Space,
    Switch,
    Tag,
    Typography,
} from 'antd';
import Table from '../../../components/common/ResponsiveTable'; // มือถือ = รายการการ์ด
import React, { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
    addServices,
    deleteService,
    getServices,
    updateService,
} from '../../../service/api/apartment';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import NumericInputControllerPage from '../components/ui/NumericInputControllerPage';

const { Text } = Typography;

/* ---------- Design tokens ---------- */
const C = {
    ink: '#0F172A',
    raised: '#1E2A4A',
    page: '#F4F5F9',
    card: '#FFFFFF',
    line: '#E6E8F0',
    muted: '#5B6478',
    sunken: '#F7F8FC',
    primary: '#4F46E5',
    primaryDeep: '#4338CA',
    primarySoft: '#EEF0FF',
    primarySoftLine: '#C7CCF5',
    primarySoftText: '#3730A3',
    okBg: '#DCFCE7',
    okFg: '#166534',
    warnBg: '#FEF3C7',
    warnFg: '#92400E',
    onInkMuted: '#A5B0C6',
    onInkIcon: '#A5B4FC',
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
.ms-root { background: ${C.page}; min-height: 100vh; padding: clamp(12px, 3vw, 32px) clamp(12px, 3vw, 32px) 56px; font-family: ${FONT}; color: ${C.ink}; }
.ms-wrap { width: 100%; display: flex; flex-direction: column; gap: 20px; }

/* Hero Banner */
.ms-banner {
  background: linear-gradient(135deg, ${C.ink} 0%, #192440 100%);
  border-radius: 20px;
  padding: 24px 28px;
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  box-shadow: 0 10px 25px -10px rgba(15, 23, 42, 0.25);
}
.ms-banner-icon {
  width: 52px; height: 52px; border-radius: 14px;
  background: rgba(165, 180, 252, 0.14);
  border: 1px solid rgba(165, 180, 252, 0.24);
  color: ${C.onInkIcon};
  display: flex; align-items: center; justify-content: center;
  font-size: 24px; flex: none;
}
.ms-banner-text { flex: 1 1 240px; min-width: 0; }
.ms-banner-title { margin: 0; font-size: 24px; font-weight: 700; color: #fff; line-height: 1.3; }
.ms-banner-sub { margin: 4px 0 0; font-size: 14px; color: ${C.onInkMuted}; }

/* KPI Summary Cards */
.ms-stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}
.ms-stat-card {
  background: ${C.card};
  border: 1px solid ${C.line};
  border-radius: 16px;
  padding: 16px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}
.ms-stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 16px -6px rgba(15, 23, 42, 0.08);
}
.ms-stat-label { font-size: 13px; color: ${C.muted}; font-weight: 500; margin-bottom: 4px; }
.ms-stat-value { font-size: 24px; font-weight: 700; color: ${C.ink}; line-height: 1.1; }
.ms-stat-icon {
  width: 44px; height: 44px; border-radius: 12px;
  display: flex; align-items: center; justify-content: center;
  font-size: 20px; flex: none;
}

/* Main Section */
.ms-section { background: ${C.card}; border: 1px solid ${C.line}; border-radius: 20px; padding: 24px; }
.ms-section-top {
  display: flex; align-items: center; justify-content: space-between;
  flex-wrap: wrap; gap: 14px; margin-bottom: 18px;
}
.ms-section-head { display: flex; align-items: center; gap: 12px; }
.ms-section-icon {
  width: 38px; height: 38px; border-radius: 10px;
  background: ${C.primarySoft}; color: ${C.primary};
  display: flex; align-items: center; justify-content: center;
  font-size: 18px; flex: none;
}
.ms-section-title { margin: 0; font-size: 17px; font-weight: 700; }
.ms-section-count { font-size: 12px; color: ${C.muted}; font-weight: 500; }

/* Filter Bar */
.ms-toolbar {
  display: flex; align-items: center; justify-content: space-between;
  flex-wrap: wrap; gap: 12px;
  background: ${C.sunken};
  border: 1px solid ${C.line};
  border-radius: 14px;
  padding: 12px;
  margin-bottom: 16px;
}
.ms-toolbar-left { flex: 1 1 240px; max-width: 340px; }
.ms-toolbar-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }

/* Table */
.ms-table-scroll { overflow-x: auto; }
.ms-table .ant-table { background: transparent; }
.ms-table .ant-table-thead > tr > th {
  background: ${C.sunken};
  color: ${C.muted};
  font-weight: 600;
  font-size: 13px;
  border-bottom: 1px solid ${C.line};
  padding: 12px 16px;
}
.ms-table .ant-table-tbody > tr > td {
  border-bottom: 1px solid ${C.line};
  padding: 14px 16px;
  transition: background 0.15s ease;
}
.ms-table .ant-table-tbody > tr:hover > td { background: #FAFBFD !important; }
.ms-row-disabled td { opacity: 0.65; }

.ms-name-wrap { display: flex; align-items: center; gap: 12px; }
.ms-item-icon {
  width: 38px; height: 38px; border-radius: 10px;
  display: flex; align-items: center; justify-content: center;
  font-size: 17px; flex: none;
}
.ms-name { font-size: 14px; font-weight: 600; color: ${C.ink}; }
.ms-name-empty { font-size: 14px; font-style: italic; color: #94A3B8; }
.ms-desc { display: block; margin-top: 2px; font-size: 12px; color: ${C.muted}; }

.ms-price-wrap { text-align: right; }
.ms-price { font-size: 15px; font-weight: 700; color: ${C.ink}; font-variant-numeric: tabular-nums; }
.ms-price-unit { font-size: 11px; color: ${C.muted}; margin-left: 3px; font-weight: 500; }
.ms-mobile-only { display: inline-block; margin-top: 4px; }

/* Buttons */
.ms-primary-btn.ant-btn-primary {
  background: ${C.primary}; color: #fff; font-weight: 600;
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.28);
}
.ms-primary-btn.ant-btn-primary:hover { background: ${C.primaryDeep} !important; }
.ms-secondary-btn.ant-btn {
  background: ${C.primarySoft}; border-color: ${C.primarySoftLine};
  color: ${C.primarySoftText}; font-weight: 600;
}
.ms-secondary-btn.ant-btn:hover {
  background: #E0E4FF !important; color: ${C.primarySoftText} !important;
  border-color: ${C.primarySoftLine} !important;
}
.ms-danger-btn.ant-btn {
  background: #FEF2F2; border-color: #FECACA; color: #DC2626; font-weight: 600;
}
.ms-danger-btn.ant-btn:hover {
  background: #FEE2E2 !important; border-color: #FCA5A5 !important; color: #B91C1C !important;
}

/* Modal */
.ms-status-box {
  display: flex; align-items: center; justify-content: space-between;
  background: ${C.sunken}; border: 1px solid ${C.line};
  border-radius: 12px; padding: 12px 16px; margin-bottom: 16px;
}
.ms-modal-actions {
  display: flex; justify-content: flex-end; gap: 12px; flex-wrap: wrap;
  border-top: 1px solid ${C.line}; padding-top: 16px; margin-top: 8px;
}
.ms-modal-actions .ant-btn { min-width: 100px; }
.ms-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr)); gap: 0 12px; }
.ms-root button:focus-visible, .ms-modal button:focus-visible { outline: 3px solid ${C.primarySoftLine}; outline-offset: 2px; }

@media (min-width: 769px) { .ms-mobile-only { display: none; } }
@media (max-width: 900px) { .ms-stats-grid { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 640px) { .ms-hide-sm { display: none; } }
@media (max-width: 600px) {
  .ms-banner { padding: 20px; }
  .ms-banner-title { font-size: 20px; }
  .ms-section { padding: 16px; }
  .ms-stats-grid { grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .ms-stat-card { padding: 12px 14px; }
  .ms-stat-value { font-size: 20px; }
}
`;

const unitTagStyle = (unit) =>
    unit === 'monthly'
        ? {
            background: C.primarySoft,
            color: C.primarySoftText,
            border: `1px solid ${C.primarySoftLine}`,
            borderRadius: 999,
            padding: '1px 10px',
            fontWeight: 600,
            margin: 0,
        }
        : {
            background: C.okBg,
            color: C.okFg,
            border: `1px solid ${C.okFg}33`,
            borderRadius: 999,
            padding: '1px 10px',
            fontWeight: 600,
            margin: 0,
        };

// เลือกไอคอนตามชื่อบริการอัตโนมัติ
const getServiceBadge = (name = '') => {
    const n = name.toLowerCase();
    if (n.includes('จอดรถ') || n.includes('รถ')) {
        return { icon: <CarOutlined />, bg: '#EEF2FF', color: '#4F46E5' };
    }
    if (n.includes('เน็ต') || n.includes('wifi') || n.includes('เคเบิล') || n.includes('ทีวี')) {
        return { icon: <WifiOutlined />, bg: '#E0F2FE', color: '#0284C7' };
    }
    if (n.includes('ทำความสะอาด') || n.includes('ซัก') || n.includes('ขยะ')) {
        return { icon: <ClearOutlined />, bg: '#DCFCE7', color: '#15803D' };
    }
    return { icon: <TagsOutlined />, bg: '#F1F5F9', color: '#475569' };
};

export default function ManageServicesPage() {
    const [services, setServices] = useState([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingService, setEditingService] = useState(null);
    // เปลี่ยนราคา: มีผลตั้งแต่บิลเดือนนี้ หรือบิลเดือนหน้า (บิลที่ออกไปแล้วไม่เปลี่ยน)
    const [effective, setEffective] = useState('current');

    // Filter states
    const [searchText, setSearchText] = useState('');
    const [unitFilter, setUnitFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');

    const {
        control,
        handleSubmit,
        reset,
        watch,
        formState: { errors },
    } = useForm({
        defaultValues: {
            name: '',
            unit: 'monthly',
            price: 0,
            status: true,
            applyToAll: false,
            description: '',
        },
    });

    const { user } = persistMiddleware();
    const accountId = user?.userPayLoad?.user?.id;

    const {
        data: servicesData,
        isLoading: isLoadingServices,
        refetch: refetchServices,
    } = useQuery({
        queryKey: ['listServices', accountId],
        queryFn: () => getServices(accountId),
        enabled: !!accountId,
    });

    useEffect(() => {
        if (servicesData?.result) {
            const mappedData = servicesData.result.map((item) => ({
                id: item._id,
                name: item.name,
                unit: item.unit,
                price: item.price,
                status: item.enabled,
                applyToAll: !!item.applyToAll,
                upcoming: item.upcoming || [],
                description: item.description,
            }));
            setServices(mappedData);
        }
    }, [servicesData]);

    const stats = useMemo(() => {
        const total = services.length;
        const active = services.filter((s) => s.status).length;
        const monthly = services.filter((s) => s.unit === 'monthly').length;
        const onetime = services.filter((s) => s.unit !== 'monthly').length;
        return { total, active, monthly, onetime };
    }, [services]);

    const filteredServices = useMemo(() => {
        return services.filter((item) => {
            const q = searchText.trim().toLowerCase();
            const matchSearch =
                !q ||
                (item.name || '').toLowerCase().includes(q) ||
                (item.description || '').toLowerCase().includes(q);
            const matchUnit = unitFilter === 'all' || item.unit === unitFilter;
            const matchStatus =
                statusFilter === 'all' ||
                (statusFilter === 'active' && item.status) ||
                (statusFilter === 'inactive' && !item.status);
            return matchSearch && matchUnit && matchStatus;
        });
    }, [services, searchText, unitFilter, statusFilter]);

    const hasActiveFilter = searchText !== '' || unitFilter !== 'all' || statusFilter !== 'all';

    const resetFilters = () => {
        setSearchText('');
        setUnitFilter('all');
        setStatusFilter('all');
    };

    const showAddModal = () => {
        setEditingService(null);
        reset({
            name: '',
            unit: 'monthly',
            price: 0,
            status: true,
            applyToAll: false,
            description: '',
        });
        setIsModalOpen(true);
    };

    const showEditModal = (service) => {
        setEditingService(service);
        reset({
            name: service.name,
            unit: service.unit,
            price: service.price,
            status: service.status,
            applyToAll: !!service.applyToAll,
            description: service.description,
        });
        setEffective('current');
        setIsModalOpen(true);
    };

    const handleCancel = () => {
        setIsModalOpen(false);
        setEditingService(null);
    };

    const handleSave = async (data) => {
        try {
            if (editingService) {
                const { upcoming: _u, ...rest } = editingService;
                const updatedService = {
                    ...rest,
                    ...data,
                    enabled: data.status,
                    effective,
                };
                // ราคาไม่ได้เปลี่ยน → ไม่ส่งราคา (กันไปยกเลิกราคาที่ตั้งเปลี่ยนไว้ล่วงหน้า)
                if (Number(data.price) === Number(editingService.price)) delete updatedService.price;
                const res = await updateService(editingService.id, updatedService);
                const when = res?.effectiveLabel || res?.data?.effectiveLabel || res?.result?.effectiveLabel;
                message.success(when
                    ? `แก้ไขบริการ "${data.name}" แล้ว — ราคาใหม่มีผลตั้งแต่บิล ${when}`
                    : `แก้ไขบริการ "${data.name}" เรียบร้อยแล้ว`);
            } else {
                const newService = {
                    accountId: accountId,
                    ...data,
                    enabled: data.status,
                };
                await addServices(newService);
                message.success(`เพิ่มบริการใหม่ "${data.name}" สำเร็จ`);
            }
            await refetchServices();
            handleCancel();
        } catch (error) {
            console.error(error);
            message.error('เกิดข้อผิดพลาด กรุณาลองใหม่');
        }
    };

    const handleDelete = async (id) => {
        try {
            await deleteService(id);
            await refetchServices();
            message.warning('ลบบริการเรียบร้อยแล้ว');
        } catch (error) {
            console.error(error);
            message.error('ลบไม่สำเร็จ');
        }
    };

    const handleStatusChange = async (checked, record) => {
        try {
            // ส่งเฉพาะสถานะ (ไม่ส่งราคา → ไม่ไปกระทบราคาที่ตั้งเปลี่ยนไว้)
            await updateService(record.id, { enabled: checked });
            await refetchServices();
            message.info(
                `เปลี่ยนสถานะของ "${record.name || 'รายการบริการ'}" เป็น ${checked ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}`
            );
        } catch (error) {
            console.error(error);
            message.error('ไม่สามารถเปลี่ยนสถานะได้');
        }
    };

    const columns = [
        {
            title: 'ชื่อบริการ',
            dataIndex: 'name',
            key: 'name',
            width: 'auto',
            ellipsis: true,
            render: (text, record) => {
                const trimmedName = (text || '').trim();
                const badge = getServiceBadge(trimmedName);
                return (
                    <div className="ms-name-wrap">
                        <div
                            className="ms-item-icon"
                            style={{ background: badge.bg, color: badge.color }}
                        >
                            {badge.icon}
                        </div>
                        <div style={{ minWidth: 0 }}>
                            {trimmedName ? (
                                <span className="ms-name">{trimmedName}</span>
                            ) : (
                                <span className="ms-name-empty">(ยังไม่ระบุชื่อบริการ)</span>
                            )}
                            {record.applyToAll && (
                                <Tag color="purple" style={{ marginLeft: 6, fontSize: 11, lineHeight: '18px', borderRadius: 99 }}>ทุกห้อง</Tag>
                            )}
                            {record.description && (
                                <span className="ms-desc">{record.description}</span>
                            )}
                        </div>
                    </div>
                );
            },
        },
        {
            title: 'ประเภท',
            dataIndex: 'unit',
            key: 'unit',
            width: 120,
            responsive: ['md'],
            render: (unit) => (
                <Tag style={unitTagStyle(unit)}>
                    {unit === 'monthly' ? 'รายเดือน' : 'ครั้งเดียว'}
                </Tag>
            ),
        },
        {
            title: 'ราคา',
            dataIndex: 'price',
            key: 'price',
            width: 150,
            align: 'right',
            render: (price, record) => (
                <div className="ms-price-wrap">
                    <span className="ms-price">฿{Number(price || 0).toLocaleString('en-US')}</span>
                    <span className="ms-price-unit">
                        {record.unit === 'monthly' ? '/ เดือน' : '/ ครั้ง'}
                    </span>
                    {(record.upcoming || []).map((u) => (
                        <div key={u.effectiveFrom} style={{ fontSize: 11, color: '#B45309', fontWeight: 600 }}>
                            → ฿{Number(u.price || 0).toLocaleString('en-US')} ตั้งแต่บิล {u.effectiveLabel}
                        </div>
                    ))}
                    <div>
                        <Tag className="ms-mobile-only" style={unitTagStyle(record.unit)}>
                            {record.unit === 'monthly' ? 'รายเดือน' : 'ครั้งเดียว'}
                        </Tag>
                    </div>
                </div>
            ),
        },
        {
            title: 'สถานะ',
            dataIndex: 'status',
            key: 'status',
            width: 100,
            align: 'center',
            render: (status, record) => (
                <Switch
                    checked={status}
                    onChange={(checked) => handleStatusChange(checked, record)}
                    aria-label={`เปิดหรือปิดใช้งาน ${record.name}`}
                />
            ),
        },
        {
            title: 'จัดการ',
            key: 'action',
            width: 185,
            align: 'center',
            render: (_, record) => (
                <Space size={8} wrap={false}>
                    <Button
                        size="middle"
                        className="ms-secondary-btn"
                        icon={<EditOutlined />}
                        onClick={() => showEditModal(record)}
                        aria-label={`แก้ไข ${record.name}`}
                    >
                        <span className="ms-hide-sm">แก้ไข</span>
                    </Button>
                    <Popconfirm
                        title="ยืนยันการลบ"
                        description={`คุณแน่ใจหรือไม่ที่จะลบบริการ "${record.name || 'รายการนี้'}"?`}
                        onConfirm={() => handleDelete(record.id)}
                        okText="ยืนยัน"
                        cancelText="ยกเลิก"
                        placement="topRight"
                    >
                        <Button
                            size="middle"
                            className="ms-danger-btn"
                            icon={<DeleteOutlined />}
                            aria-label={`ลบ ${record.name}`}
                        >
                            <span className="ms-hide-sm">ลบ</span>
                        </Button>
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>
            <div className="ms-root">
                <div className="ms-wrap">
                    {/* PageHeader */}
                    <header className="ms-banner">
                        <div className="ms-banner-icon" aria-hidden="true">
                            <SettingOutlined />
                        </div>
                        <div className="ms-banner-text">
                            <h1 className="ms-banner-title">จัดการค่าบริการเพิ่มเติม</h1>
                            <p className="ms-banner-sub">
                                เพิ่ม ลบ หรือแก้ไขค่าบริการอื่นๆ สำหรับอพาร์ทเมนท์
                            </p>
                        </div>
                        <Button
                            className="ms-primary-btn"
                            type="primary"
                            icon={<PlusOutlined />}
                            onClick={showAddModal}
                        >
                            เพิ่มบริการใหม่
                        </Button>
                    </header>

                    {/* KPI Summary Cards */}
                    <div className="ms-stats-grid">
                        <div className="ms-stat-card">
                            <div>
                                <div className="ms-stat-label">บริการทั้งหมด</div>
                                <div className="ms-stat-value">{stats.total}</div>
                            </div>
                            <div
                                className="ms-stat-icon"
                                style={{ background: C.primarySoft, color: C.primary }}
                            >
                                <AppstoreAddOutlined />
                            </div>
                        </div>
                        <div className="ms-stat-card">
                            <div>
                                <div className="ms-stat-label">เปิดใช้งานอยู่</div>
                                <div className="ms-stat-value" style={{ color: C.okFg }}>
                                    {stats.active}
                                </div>
                            </div>
                            <div
                                className="ms-stat-icon"
                                style={{ background: C.okBg, color: C.okFg }}
                            >
                                <CheckCircleOutlined />
                            </div>
                        </div>
                        <div className="ms-stat-card">
                            <div>
                                <div className="ms-stat-label">คิดค่าบริการรายเดือน</div>
                                <div className="ms-stat-value">{stats.monthly}</div>
                            </div>
                            <div
                                className="ms-stat-icon"
                                style={{ background: '#E0F2FE', color: '#0284C7' }}
                            >
                                <CalendarOutlined />
                            </div>
                        </div>
                        <div className="ms-stat-card">
                            <div>
                                <div className="ms-stat-label">คิดค่าบริการครั้งเดียว</div>
                                <div className="ms-stat-value">{stats.onetime}</div>
                            </div>
                            <div
                                className="ms-stat-icon"
                                style={{ background: C.warnBg, color: C.warnFg }}
                            >
                                <TagsOutlined />
                            </div>
                        </div>
                    </div>

                    {/* Table Section */}
                    <section className="ms-section">
                        <div className="ms-section-top">
                            <div className="ms-section-head">
                                <span className="ms-section-icon" aria-hidden="true">
                                    <AppstoreAddOutlined />
                                </span>
                                <div>
                                    <h2 className="ms-section-title">รายการค่าบริการ</h2>
                                    <span className="ms-section-count">
                                        แสดง {filteredServices.length} จากทั้งหมด {services.length} รายการ
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Search & Filter Toolbar */}
                        <div className="ms-toolbar">
                            <div className="ms-toolbar-left">
                                <Input
                                    allowClear
                                    prefix={<SearchOutlined style={{ color: C.muted }} />}
                                    placeholder="ค้นหาชื่อบริการ หรือคำอธิบาย..."
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                />
                            </div>
                            <div className="ms-toolbar-right">
                                <Segmented
                                    value={unitFilter}
                                    onChange={setUnitFilter}
                                    options={[
                                        { label: 'ทั้งหมด', value: 'all' },
                                        { label: 'รายเดือน', value: 'monthly' },
                                        { label: 'ครั้งเดียว', value: 'onetime' },
                                    ]}
                                />
                                <Select
                                    value={statusFilter}
                                    onChange={setStatusFilter}
                                    style={{ width: 135 }}
                                    options={[
                                        { label: 'สถานะ: ทั้งหมด', value: 'all' },
                                        { label: 'เปิดใช้งาน', value: 'active' },
                                        { label: 'ปิดใช้งาน', value: 'inactive' },
                                    ]}
                                />
                                {hasActiveFilter && (
                                    <Button icon={<CloseCircleOutlined />} onClick={resetFilters}>
                                        ล้างตัวกรอง
                                    </Button>
                                )}
                            </div>
                        </div>

                        <div className="ms-table-scroll">
                            <Table
                                className="ms-table"
                                columns={columns}
                                dataSource={filteredServices}
                                rowKey="id"
                                loading={isLoadingServices}
                                rowClassName={(record) =>
                                    !record.status ? 'ms-row-disabled' : ''
                                }
                                locale={{
                                    emptyText: (
                                        <Empty
                                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                                            description={
                                                hasActiveFilter
                                                    ? 'ไม่พบรายการบริการที่ตรงกับเงื่อนไขการค้นหา'
                                                    : 'ยังไม่มีรายการค่าบริการเพิ่มเติม'
                                            }
                                        />
                                    ),
                                }}
                                pagination={{
                                    pageSize: 10,
                                    showSizeChanger: false,
                                    showQuickJumper: false,
                                    showTotal: (total, range) => (
                                        <span style={{ fontSize: 12, color: C.muted }}>
                                            {`${range[0]}-${range[1]} จาก ${total} รายการ`}
                                        </span>
                                    ),
                                }}
                                scroll={{ x: 680 }}
                            />
                        </div>
                    </section>
                </div>
            </div>

            {/* Modal */}
            <Modal
                title={
                    <span style={{ fontSize: 18, fontWeight: 700 }}>
                        {editingService ? 'แก้ไขบริการ' : 'เพิ่มบริการใหม่'}
                    </span>
                }
                open={isModalOpen}
                onCancel={handleCancel}
                footer={null}
                destroyOnClose
                width="100%"
                rootClassName="ms-modal"
                style={{ maxWidth: 560, top: 40 }}
                styles={{
                    content: { borderRadius: 20, padding: 24 },
                    body: { maxHeight: '80vh', overflowY: 'auto' },
                }}
            >
                <Form
                    layout="vertical"
                    onFinish={handleSubmit(handleSave)}
                    style={{ paddingTop: 12 }}
                >
                    <Form.Item
                        label="ชื่อบริการ"
                        required
                        validateStatus={errors.name ? 'error' : ''}
                        help={errors.name?.message}
                    >
                        <NumericInputControllerPage
                            type="string"
                            controllerName="name"
                            control={control}
                            rulesName="กรุณากรอกชื่อบริการ"
                            placeholder="เช่น ค่าที่จอดรถ, ค่าอินเทอร์เน็ต"
                        />
                    </Form.Item>

                    <div className="ms-grid-2">
                        <Form.Item label="ประเภทการเรียกเก็บ" required>
                            <NumericInputControllerPage
                                type="select"
                                controllerName="unit"
                                control={control}
                                selectOptions={[
                                    { value: 'monthly', name: 'รายเดือน' },
                                    { value: 'onetime', name: 'ครั้งเดียว' },
                                ]}
                            />
                        </Form.Item>
                        <Form.Item
                            label="ราคา"
                            required
                            validateStatus={errors.price ? 'error' : ''}
                            help={errors.price?.message}
                        >
                            <NumericInputControllerPage
                                type="number"
                                controllerName="price"
                                control={control}
                                rulesName="ราคาต้องมากกว่า 0"
                                placeholder="0"
                                prefix="฿"
                            />
                        </Form.Item>
                    </div>

                    {editingService && Number(watch('price')) !== Number(editingService.price) && (
                        <Form.Item label="ราคาใหม่มีผลตั้งแต่">
                            <Segmented
                                block
                                value={effective}
                                onChange={setEffective}
                                options={[
                                    { value: 'current', label: 'บิลเดือนนี้' },
                                    { value: 'next', label: 'บิลเดือนหน้า' },
                                ]}
                            />
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                บิลที่ออกไปแล้วไม่เปลี่ยนตาม
                            </Text>
                        </Form.Item>
                    )}

                    <Form.Item label="คำอธิบาย (ถ้ามี)">
                        <Controller
                            name="description"
                            control={control}
                            render={({ field }) => (
                                <Input.TextArea
                                    {...field}
                                    rows={3}
                                    placeholder="รายละเอียดเพิ่มเติมเกี่ยวกับบริการนี้"
                                />
                            )}
                        />
                    </Form.Item>

                    <div className="ms-status-box">
                        <div>
                            <div style={{ fontWeight: 600, fontSize: 14 }}>สถานะการใช้งาน</div>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                เปิดใช้งานเพื่อให้สามารถเลือกบริการนี้ในสัญญาเช่าหรือบิลได้
                            </Text>
                        </div>
                        <Controller
                            name="status"
                            control={control}
                            render={({ field }) => (
                                <Switch checked={field.value} onChange={field.onChange} />
                            )}
                        />
                    </div>

                    <div className="ms-status-box" style={{ marginTop: 12 }}>
                        <div>
                            <div style={{ fontWeight: 600, fontSize: 14 }}>ใช้กับทุกห้อง</div>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                ทุกห้องที่มีผู้เช่าจะได้ค่าบริการนี้ในบิลอัตโนมัติ ไม่ต้องเพิ่มทีละห้อง (รวมผู้เช่าที่เข้าใหม่)
                            </Text>
                        </div>
                        <Controller
                            name="applyToAll"
                            control={control}
                            render={({ field }) => (
                                <Switch checked={!!field.value} onChange={field.onChange} />
                            )}
                        />
                    </div>

                    <div className="ms-modal-actions">
                        <Button className="ms-secondary-btn" onClick={handleCancel}>
                            ยกเลิก
                        </Button>
                        <Button className="ms-primary-btn" type="primary" htmlType="submit">
                            บันทึก
                        </Button>
                    </div>
                </Form>
            </Modal>
        </ConfigProvider>
    );
}