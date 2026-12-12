import React, { useState, useEffect, useMemo } from 'react'
import {
    Modal,
    Form,
    Input,
    Select,
    Switch,
    Button,
    Space,
    Tag,
    Tooltip,
    Typography,
    ConfigProvider,
} from 'antd';
import Table from '../../../../components/common/ResponsiveTable'; // มือถือ = รายการการ์ด
import {
    UserOutlined,
    EditOutlined,
    DeleteOutlined,
    CheckCircleOutlined,
    StopOutlined,
    PlusOutlined,
    TeamOutlined,
    SafetyCertificateOutlined,
    SearchOutlined,
} from '@ant-design/icons'
import { toast } from 'react-toastify'
import PageHeader from '../../../../components/common/PageHeader'
import UserPermissionsModal from '../../../../components/permissions/UserPermissionsModal'
import PermissionEditor from '../../../../components/permissions/PermissionEditor'
import { PRESETS, fromPreset } from '../../../../components/permissions/presets'
import { useQuery } from '@tanstack/react-query'
import { getMyPermissions } from '../../../../service/api/permissions'
import persistMiddleware from '../../../../service/zustand/middleware/persistMiddleware'
import {
    listUsers,
    createUser as apiCreateUser,
    updateUser as apiUpdateUser,
    deleteUser as apiDeleteUser,
    toggleUser as apiToggleUser,
} from '../../../../service/api/users'

const { Text } = Typography
const { Option } = Select
const { confirm } = Modal

const ROLE_LEVELS = { Developer: 4, Owner: 3, Admin: 2, User: 1 }
// ชื่อ role ภาษาไทยสำหรับแสดงผล (ค่าที่บันทึกยังเป็นภาษาอังกฤษเหมือนเดิม)
const ROLE_TH = { Developer: 'Developer', Owner: 'เจ้าของหอพัก', Admin: 'ผู้ดูแล', User: 'ผู้เช่า' }
const roleTh = (r) => ROLE_TH[String(r || '').trim()] || r

const ROLE_STYLE = {
    Developer: { bg: '#EEF2FF', color: '#3730A3', border: '#C7D2FE' },
    Owner: { bg: '#FEF3C7', color: '#92400E', border: '#FDE68A' },
    Admin: { bg: '#E0F2FE', color: '#075985', border: '#BAE6FD' },
    User: { bg: '#F1F5F9', color: '#334155', border: '#E2E8F0' },
}

const C = {
    ink: '#0F172A',
    muted: '#5B6478',
    line: '#E6E8F0',
    page: '#F4F5F9',
    card: '#FFFFFF',
    sunken: '#F7F8FC',
    primary: '#4F46E5',
    primaryDeep: '#4338CA',
    primarySoft: '#EEF0FF',
    primarySoftLine: '#C7CCF5',
    primarySoftText: '#3730A3',
    okBg: '#DCFCE7',
    okFg: '#166534',
    dangerBg: '#FEF2F2',
    dangerLine: '#FECACA',
    dangerFg: '#DC2626',
}

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif"
const theme = {
    token: {
        colorPrimary: C.primary,
        borderRadius: 12,
        fontFamily: FONT,
        controlHeight: 42,
    },
}

const css = `
.mu-root {
    background: ${C.page}; min-height: 100vh;
    padding: clamp(12px, 3vw, 32px) clamp(12px, 3vw, 32px) 56px; font-family: ${FONT}; color: ${C.ink}; box-sizing: border-box;
}
.mu-wrap { width: 100%; display: flex; flex-direction: column; gap: 20px; }

.mu-stats {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px;
}
.mu-stat {
    background: ${C.card}; border: 1px solid ${C.line}; border-radius: 16px;
    padding: 16px 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.mu-stat-label { font-size: 13px; color: ${C.muted}; font-weight: 500; margin-bottom: 4px; }
.mu-stat-val { font-size: 24px; font-weight: 700; color: ${C.ink}; line-height: 1.1; }
.mu-stat-icon {
    width: 42px; height: 42px; border-radius: 12px;
    display: flex; align-items: center; justify-content: center; font-size: 20px; flex: none;
}

.mu-section {
    background: ${C.card}; border: 1px solid ${C.line}; border-radius: 20px; padding: 24px;
}
.mu-toolbar {
    display: flex; justify-content: space-between; align-items: center;
    gap: 12px; flex-wrap: wrap;
    background: ${C.sunken}; border: 1px solid ${C.line};
    border-radius: 14px; padding: 12px; margin-bottom: 16px;
}
.mu-toolbar-left { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; flex: 1 1 280px; }

.mu-user-cell { display: flex; align-items: center; gap: 10px; }
.mu-avatar {
    width: 34px; height: 34px; border-radius: 10px;
    background: ${C.primarySoft}; color: ${C.primaryDeep};
    font-weight: 700; font-size: 14px;
    display: inline-flex; align-items: center; justify-content: center; flex: none;
    text-transform: uppercase;
}
.mu-status-pill {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 3px 10px; border-radius: 999px; font-size: 12.5px; font-weight: 600;
}
.mu-status-pill.is-on { background: ${C.okBg}; color: ${C.okFg}; }
.mu-status-pill.is-off { background: #F1F5F9; color: #64748B; }
.mu-dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }

.mu-primary-btn.ant-btn-primary {
    background: ${C.primary}; color: #fff; font-weight: 600;
    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.25);
}
.mu-primary-btn.ant-btn-primary:hover { background: ${C.primaryDeep} !important; }
.mu-edit-btn.ant-btn {
    background: ${C.primarySoft}; border-color: ${C.primarySoftLine};
    color: ${C.primarySoftText}; font-weight: 600;
}
.mu-edit-btn.ant-btn:hover {
    background: #E0E4FF !important; border-color: ${C.primarySoftLine} !important; color: ${C.primarySoftText} !important;
}
.mu-del-btn.ant-btn {
    background: ${C.dangerBg}; border-color: ${C.dangerLine}; color: ${C.dangerFg}; font-weight: 600;
}
.mu-del-btn.ant-btn:hover {
    background: #FEE2E2 !important; border-color: #FCA5A5 !important; color: #B91C1C !important;
}

.mu-table .ant-table-thead > tr > th {
    background: ${C.sunken}; color: ${C.muted}; font-weight: 600; font-size: 13px;
    border-bottom: 1px solid ${C.line}; padding: 12px 14px;
}
.mu-table .ant-table-tbody > tr > td {
    border-bottom: 1px solid ${C.line}; padding: 12px 14px;
}
.mu-table .ant-table-tbody > tr:hover > td { background: #FAFBFD !important; }

@media (max-width: 768px) {
    .mu-stats { grid-template-columns: repeat(2, 1fr); }
    .mu-section { padding: 16px; border-radius: 16px; }
}
@media (max-width: 420px) {
    .mu-stats { grid-template-columns: 1fr; }
}
`

const ALL_ROLES = ['Developer', 'Owner', 'Admin', 'User']

const allowedRolesFor = (currentRole) => {
    const currentLevel = ROLE_LEVELS[currentRole] || 0
    return ALL_ROLES.filter((r) => ROLE_LEVELS[r] < currentLevel)
}

const statusBadge = ({ enabled }) => (
    <span className={`mu-status-pill ${enabled ? 'is-on' : 'is-off'}`}>
        <span className="mu-dot" aria-hidden="true" />
        {enabled ? 'ใช้งาน' : 'หยุดใช้งาน'}
    </span>
)

const ManageUserForm = () => {
    const { user, currentApartmentId } = persistMiddleware()
    const currentUserId = user?.userPayLoad?.user?.id
    const currentRole = String(user?.userPayLoad?.user?.role || '').trim()
    const roleOptions = allowedRolesFor(currentRole)

    const [users, setUsers] = useState([])
    const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 })
    const [loading, setLoading] = useState(false)
    const [modal, setModal] = useState(false)
    const [permUser, setPermUser] = useState(null)
    const canSetPerms = currentRole === 'Owner' || currentRole === 'Developer'
    const [editId, setEditId] = useState(null)
    const [form] = Form.useForm()
    // สิทธิ์ของพนักงานที่กำลังสร้าง (บังคับเลือกชุดสิทธิ์ แล้วปรับรายเมนูต่อได้)
    const watchRole = Form.useWatch('role', form)
    const [permDraft, setPermDraft] = useState({})
    const [permDetail, setPermDetail] = useState(false)
    const { data: permMeta } = useQuery({ queryKey: ['perm-menus'], queryFn: getMyPermissions, enabled: canSetPerms, staleTime: 10 * 60 * 1000 })
    const permMenus = permMeta?.menus || []
    const [saving, setSaving] = useState(false)
    const [searchValue, setSearchValue] = useState('')
    const [roleFilter, setRoleFilter] = useState('all')

    const fetchUsers = async (
        page = 1,
        limit = pagination.pageSize,
        search = searchValue
    ) => {
        setLoading(true)
        try {
            const res = await listUsers({
                page,
                limit,
                search,
                apartmentId: currentApartmentId,
            })
            const data = res?.result ?? res
            setUsers(data?.users ?? [])
            setPagination({
                total: data?.pagination?.total ?? (data?.users?.length ?? 0),
                pageSize: data?.pagination?.limit ?? limit,
                current: data?.pagination?.page ?? page,
            })
        } catch (error) {
            toast.error(error?.response?.data?.message || error.message || 'ดึงรายการผู้ใช้ไม่สำเร็จ')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchUsers(1, pagination.pageSize, '')
    }, [currentApartmentId])

    const displayedUsers = useMemo(() => {
        if (roleFilter === 'all') return users
        return users.filter((u) => (u.role?.name || u.role) === roleFilter)
    }, [users, roleFilter])

    const stats = useMemo(() => {
        const total = pagination.total || users.length
        const active = users.filter((u) => u.enabled).length
        const tenants = users.filter((u) => (u.role?.name || u.role) === 'User').length
        return { total, active, tenants }
    }, [users, pagination.total])

    const handleCreate = () => {
        setPermDraft({})
        setPermDetail(false)
        setEditId(null)
        form.resetFields()
        form.setFieldsValue({
            role: roleOptions[0] || '',
            enabled: true,
            password: '',
            confirmPassword: '',
        })
        setModal(true)
    }

    const handleEdit = (record) => {
        setEditId(record._id)
        form.resetFields()
        form.setFieldsValue({
            username: record.username,
            role: record.role?.name || record.role || '',
            enabled: record.enabled,
            password: '',
            confirmPassword: '',
        })
        setModal(true)
    }

    const handleToggle = async (record) => {
        if (String(record._id) === String(currentUserId)) return
        try {
            await apiToggleUser(record._id, !record.enabled)
            toast.success(record.enabled ? 'หยุดใช้งานสำเร็จ' : 'เปิดใช้งานสำเร็จ')
            fetchUsers(pagination.current, pagination.pageSize, searchValue)
        } catch (error) {
            toast.error(error?.response?.data?.message || error.message || 'เปลี่ยนสถานะไม่สำเร็จ')
        }
    }

    const handleDelete = async (record) => {
        if (String(record._id) === String(currentUserId)) return
        confirm({
            title: `ลบผู้ใช้ "${record.username}" ใช่หรือไม่?`,
            content: 'ข้อมูลผู้ใช้จะถูกลบถาวรและกู้คืนไม่ได้',
            okText: 'ลบ',
            okButtonProps: { danger: true },
            cancelText: 'ยกเลิก',
            async onOk() {
                try {
                    await apiDeleteUser(record._id)
                    toast.success('ลบผู้ใช้สำเร็จ')
                    fetchUsers(pagination.current, pagination.pageSize, searchValue)
                } catch (error) {
                    toast.error(error?.response?.data?.message || error.message || 'ลบผู้ใช้ไม่สำเร็จ')
                }
            },
        })
    }

    const handleSubmit = async (values) => {
        setSaving(true)
        try {
            const isEdit = !!editId
            const target = users.find((u) => String(u._id) === String(editId))
            const payload = {
                ...(isEdit && values.role !== (target?.role?.name || target?.role)
                    ? { role: values.role }
                    : {}),
                ...(values.enabled !== undefined ? { enabled: values.enabled } : {}),
                ...(currentApartmentId ? { apartmentId: currentApartmentId } : {}),
            }
            if (values.password) {
                payload.password = values.password
                payload.confirmPassword = values.confirmPassword
            }

            if (isEdit) {
                await apiUpdateUser(editId, payload)
                toast.success('อัปเดตผู้ใช้สำเร็จ')
            } else {
                await apiCreateUser({
                    username: values.username,
                    password: values.password,
                    confirmPassword: values.confirmPassword,
                    role: values.role,
                    enabled: values.enabled ?? true,
                    apartmentId: currentApartmentId || undefined,
                    ...(values.role === 'Admin' && Object.keys(permDraft).length ? { permissions: permDraft } : {}),
                })
                toast.success('สร้างผู้ใช้สำเร็จ')
            }

            setModal(false)
            fetchUsers(pagination.current, pagination.pageSize, searchValue)
        } catch (error) {
            toast.error(error?.response?.data?.message || error.message || 'บันทึกผู้ใช้ไม่สำเร็จ')
        } finally {
            setSaving(false)
        }
    }

    const columns = [
        {
            title: 'ชื่อผู้ใช้',
            dataIndex: 'username',
            key: 'username',
            width: 230,
            mobile: 'title',
            render: (text) => (
                <div className="mu-user-cell">
                    <span className="mu-avatar" aria-hidden="true">
                        {String(text || '?').slice(0, 1)}
                    </span>
                    <Text strong style={{ fontSize: 14 }}>
                        {text}
                    </Text>
                </div>
            ),
        },
        {
            title: 'บทบาท',
            dataIndex: 'role',
            key: 'role',
            width: 145,
            render: (role) => {
                const rawRole = String(role?.name || role || '').trim()
                const rStyle = ROLE_STYLE[rawRole] || ROLE_STYLE.User
                if (!rawRole) return '-'
                return (
                    <Tag
                        style={{
                            background: rStyle.bg,
                            color: rStyle.color,
                            border: `1px solid ${rStyle.border}`,
                            borderRadius: 999,
                            fontWeight: 600,
                            padding: '1px 10px',
                            margin: 0,
                        }}
                    >
                        {roleTh(rawRole)}
                    </Tag>
                )
            },
        },
        {
            title: 'อพาร์ทเมนท์',
            dataIndex: 'apartmentId',
            key: 'apartment',
            width: 180,
            render: (apartment) => {
                if (!apartment) return <Text type="secondary">-</Text>
                return typeof apartment === 'object'
                    ? apartment.apartmentName || '-'
                    : String(apartment)
            },
        },
        {
            title: 'สถานะ',
            key: 'status',
            width: 125,
            render: (_, record) => statusBadge(record),
        },
        {
            title: 'สร้างเมื่อ',
            dataIndex: 'createdAt',
            key: 'createdAt',
            width: 175,
            mobile: false,
            render: (text) =>
                text ? (
                    <Text type="secondary" style={{ fontSize: 13 }}>
                        {new Date(text).toLocaleString('th-TH')}
                    </Text>
                ) : (
                    '-'
                ),
        },
        {
            title: 'จัดการ',
            key: 'action',
            width: canSetPerms ? 300 : 215,
            fixed: 'right',
            render: (_, record) => {
                const isSelf = String(record._id) === String(currentUserId)
                if (isSelf) {
                    return (
                        <Tag
                            style={{
                                borderRadius: 999,
                                padding: '2px 10px',
                                background: C.sunken,
                                border: `1px solid ${C.line}`,
                                color: C.muted,
                            }}
                        >
                            บัญชีของฉัน
                        </Tag>
                    )
                }

                const isStaffRow = String(record.role?.name || record.role || '').trim() === 'Admin'
                return (
                    <Space size={6} wrap={false}>
                        {canSetPerms && isStaffRow && (
                            <Tooltip title="กำหนดสิทธิ์ว่าเห็น/แก้ไขเมนูไหนได้บ้าง">
                                <Button size="middle" icon={<SafetyCertificateOutlined />} onClick={() => setPermUser(record)}
                                    aria-label={`สิทธิ์ของ ${record.username}`}>สิทธิ์</Button>
                            </Tooltip>
                        )}
                        <Tooltip
                            title={
                                roleOptions.length
                                    ? 'แก้ไขผู้ใช้'
                                    : 'ไม่มีบทบาทที่แก้ไขได้สำหรับบทบาทปัจจุบัน'
                            }
                        >
                            <Button
                                size="middle"
                                className="mu-edit-btn"
                                icon={<EditOutlined />}
                                onClick={() => handleEdit(record)}
                                disabled={!roleOptions.length}
                                aria-label={`แก้ไข ${record.username}`}
                            />
                        </Tooltip>

                        <Tooltip title={record.enabled ? 'หยุดใช้งานบัญชีนี้' : 'เปิดใช้งานบัญชีนี้'}>
                            <Button
                                size="middle"
                                icon={
                                    record.enabled ? <StopOutlined /> : <CheckCircleOutlined />
                                }
                                onClick={() => handleToggle(record)}
                                type={record.enabled ? 'default' : 'primary'}
                                aria-label={
                                    record.enabled
                                        ? `หยุดใช้งาน ${record.username}`
                                        : `เปิดใช้งาน ${record.username}`
                                }
                            />
                        </Tooltip>

                        <Tooltip title="ลบผู้ใช้">
                            <Button
                                size="middle"
                                className="mu-del-btn"
                                icon={<DeleteOutlined />}
                                onClick={() => handleDelete(record)}
                                aria-label={`ลบ ${record.username}`}
                            >
                                ลบ
                            </Button>
                        </Tooltip>
                    </Space>
                )
            },
        },
    ]

    return (
        <ConfigProvider theme={theme}>
            <style>{css}</style>
            <div className="mu-root">
                <div className="mu-wrap">
                    <PageHeader
                        title="จัดการผู้ใช้งาน"
                        subtitle="สร้าง แก้ไข และกำหนดสถานะบัญชีผู้ใช้ในระบบ"
                        icon={<UserOutlined />}
                        action={
                            <Button
                                type="primary"
                                className="mu-primary-btn"
                                icon={<PlusOutlined />}
                                onClick={handleCreate}
                                disabled={!roleOptions.length}
                            >
                                เพิ่มผู้ใช้
                            </Button>
                        }
                    />

                    {/* KPI Summary */}
                    <div className="mu-stats">
                        <div className="mu-stat">
                            <div>
                                <div className="mu-stat-label">บัญชีผู้ใช้ทั้งหมด</div>
                                <div className="mu-stat-val">{stats.total}</div>
                            </div>
                            <div
                                className="mu-stat-icon"
                                style={{ background: C.primarySoft, color: C.primary }}
                            >
                                <TeamOutlined />
                            </div>
                        </div>
                        <div className="mu-stat">
                            <div>
                                <div className="mu-stat-label">กำลังใช้งานอยู่</div>
                                <div className="mu-stat-val" style={{ color: C.okFg }}>
                                    {stats.active}
                                </div>
                            </div>
                            <div
                                className="mu-stat-icon"
                                style={{ background: C.okBg, color: C.okFg }}
                            >
                                <SafetyCertificateOutlined />
                            </div>
                        </div>
                        <div className="mu-stat">
                            <div>
                                <div className="mu-stat-label">ผู้เช่าในหน้านี้</div>
                                <div className="mu-stat-val">{stats.tenants}</div>
                            </div>
                            <div
                                className="mu-stat-icon"
                                style={{ background: '#E0F2FE', color: '#0284C7' }}
                            >
                                <UserOutlined />
                            </div>
                        </div>
                    </div>

                    <section className="mu-section">
                        <div className="mu-toolbar">
                            <div className="mu-toolbar-left">
                                <Input.Search
                                    placeholder="ค้นหาชื่อผู้ใช้..."
                                    aria-label="ค้นหาชื่อผู้ใช้"
                                    prefix={<SearchOutlined style={{ color: C.muted }} />}
                                    value={searchValue}
                                    onChange={(e) => setSearchValue(e.target.value)}
                                    onSearch={(val) => fetchUsers(1, pagination.pageSize, val)}
                                    allowClear
                                    style={{ maxWidth: 320, flex: '1 1 200px' }}
                                />

                                <Select
                                    value={roleFilter}
                                    onChange={setRoleFilter}
                                    style={{ width: 165 }}
                                    options={[
                                        { label: 'บทบาท: ทั้งหมด', value: 'all' },
                                        ...ALL_ROLES.map((r) => ({
                                            label: roleTh(r),
                                            value: r,
                                        })),
                                    ]}
                                />
                            </div>

                            {roleOptions.length === 0 && (
                                <Text style={{ color: '#92400E', fontSize: 13 }}>
                                    บทบาทปัจจุบันไม่สามารถสร้างหรือแก้ไขผู้ใช้บทบาทอื่นได้
                                </Text>
                            )}
                        </div>

                        <Table
                            className="mu-table"
                            rowKey="_id"
                            dataSource={displayedUsers}
                            columns={columns}
                            loading={loading}
                            pagination={{
                                ...pagination,
                                showSizeChanger: true,
                                showTotal: (total, range) => (
                                    <span style={{ fontSize: 12, color: C.muted }}>
                                        {`${range[0]}-${range[1]} จาก ${total} รายการ`}
                                    </span>
                                ),
                                onChange: (page, pageSize) =>
                                    fetchUsers(page, pageSize, searchValue),
                            }}
                            scroll={{ x: 'max-content' }}
                        />
                    </section>
                </div>

                <UserPermissionsModal user={permUser} open={!!permUser} onClose={() => setPermUser(null)} />

                <Modal
                    title={
                        <span style={{ fontSize: 18, fontWeight: 700 }}>
                            {editId ? 'แก้ไขผู้ใช้' : 'เพิ่มผู้ใช้ใหม่'}
                        </span>
                    }
                    open={modal}
                    onOk={() => form.submit()}
                    onCancel={() => setModal(false)}
                    confirmLoading={saving}
                    okText="บันทึก"
                    cancelText="ยกเลิก"
                    destroyOnHidden
                    centered
                    width={520}
                    styles={{ content: { borderRadius: 20, padding: 24 } }}
                >
                    <Form
                        form={form}
                        layout="vertical"
                        onFinish={handleSubmit}
                        style={{ paddingTop: 10 }}
                    >
                        <Form.Item
                            name="username"
                            label="ชื่อผู้ใช้"
                            rules={[
                                { required: true, message: 'กรุณากรอกชื่อผู้ใช้' },
                                { min: 3, message: 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร' },
                            ]}
                        >
                            <Input disabled={!!editId} placeholder="เช่น tenant01" />
                        </Form.Item>

                        {!roleOptions.length ? (
                            <Form.Item
                                name="role"
                                label="บทบาท"
                                extra="ไม่มีบทบาทที่สร้างได้สำหรับบทบาทปัจจุบัน"
                            >
                                <Input disabled placeholder="-" />
                            </Form.Item>
                        ) : (
                            <Form.Item
                                name="role"
                                label="บทบาท"
                                rules={[{ required: true, message: 'กรุณาเลือกบทบาท' }]}
                            >
                                <Select placeholder="เลือกบทบาท">
                                    {roleOptions.map((r) => (
                                        <Option key={r} value={r}>
                                            {roleTh(r)}
                                        </Option>
                                    ))}
                                </Select>
                            </Form.Item>
                        )}

                        {!editId && watchRole === 'Admin' && canSetPerms && (
                            <>
                                <Form.Item
                                    name="permPreset"
                                    label="ตำแหน่ง / สิทธิ์"
                                    rules={[{ required: true, message: 'กรุณาเลือกว่าพนักงานคนนี้ทำอะไรได้บ้าง' }]}
                                    extra={
                                        <Button type="link" size="small" style={{ padding: 0 }} disabled={!Object.keys(permDraft).length}
                                            onClick={() => setPermDetail((v) => !v)}>
                                            {permDetail ? 'ซ่อนรายเมนู' : 'ปรับละเอียดรายเมนู'}
                                        </Button>
                                    }
                                >
                                    <Select
                                        placeholder="เลือกชุดสิทธิ์"
                                        onChange={(k) => setPermDraft(fromPreset(k, permMenus))}
                                        options={Object.entries(PRESETS).map(([k, p]) => ({
                                            value: k,
                                            label: p.hint ? `${p.label} — ${p.hint}` : p.label,
                                        }))}
                                    />
                                </Form.Item>
                                {permDetail && Object.keys(permDraft).length > 0 && (
                                    <div style={{ border: '1px solid #E6E8F0', borderRadius: 12, padding: '4px 12px', marginBottom: 16, maxHeight: 320, overflowY: 'auto' }}>
                                        <PermissionEditor menus={permMenus} value={permDraft} onChange={setPermDraft} />
                                    </div>
                                )}
                            </>
                        )}

                        <Form.Item
                            name="enabled"
                            label="สถานะการใช้งาน"
                            valuePropName="checked"
                            initialValue={true}
                        >
                            <Switch checkedChildren="เปิด" unCheckedChildren="ปิด" />
                        </Form.Item>

                        <Form.Item
                            name="password"
                            label={editId ? 'รหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)' : 'รหัสผ่าน'}
                            rules={[
                                { min: 6, message: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' },
                                ({ getFieldValue }) => ({
                                    validator: (_, value) => {
                                        if (!value && !editId) {
                                            return Promise.reject(new Error('กรุณากรอกรหัสผ่าน'))
                                        }
                                        if (value && getFieldValue('confirmPassword') !== value) {
                                            return Promise.reject(new Error('รหัสผ่านไม่ตรงกัน'))
                                        }
                                        return Promise.resolve()
                                    },
                                }),
                            ]}
                        >
                            <Input.Password placeholder="อย่างน้อย 6 ตัวอักษร" />
                        </Form.Item>

                        <Form.Item
                            name="confirmPassword"
                            label={editId ? 'ยืนยันรหัสผ่านใหม่' : 'ยืนยันรหัสผ่าน'}
                            dependencies={['password']}
                            rules={[
                                ({ getFieldValue }) => ({
                                    validator: (_, value) => {
                                        if (getFieldValue('password') && !value) {
                                            return Promise.reject(new Error('กรุณายืนยันรหัสผ่าน'))
                                        }
                                        if (value && value !== getFieldValue('password')) {
                                            return Promise.reject(new Error('รหัสผ่านไม่ตรงกัน'))
                                        }
                                        return Promise.resolve()
                                    },
                                }),
                            ]}
                        >
                            <Input.Password placeholder="กรอกรหัสผ่านอีกครั้ง" />
                        </Form.Item>
                    </Form>
                </Modal>
            </div>
        </ConfigProvider>
    )
}

export default ManageUserForm