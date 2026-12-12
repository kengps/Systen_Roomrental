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
} from 'antd'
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
import { useQuery } from '@tanstack/react-query'
import { toast } from 'react-toastify'
import Table from '../../../../components/common/ResponsiveTable'
import PageHeader from '../../../../components/common/PageHeader'
import UserPermissionsModal from '../../../../components/permissions/UserPermissionsModal'
import PermissionEditor from '../../../../components/permissions/PermissionEditor'
import { PRESETS, fromPreset } from '../../../../components/permissions/presets'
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
const ROLE_TH = {
    Developer: 'Developer',
    Owner: 'เจ้าของหอพัก',
    Admin: 'ผู้ดูแล',
    User: 'ผู้เช่า',
}
const roleTh = (r) => ROLE_TH[String(r || '').trim()] || r

const ROLE_STYLE = {
    Developer: { bg: '#EEF2FF', color: '#3730A3', border: '#C7D2FE' },
    Owner: { bg: '#FEF3C7', color: '#92400E', border: '#FDE68A' },
    Admin: { bg: '#E0F2FE', color: '#075985', border: '#BAE6FD' },
    User: { bg: '#F1F5F9', color: '#334155', border: '#E2E8F0' },
}

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif"

const theme = {
    token: {
        colorPrimary: '#4F46E5',
        borderRadius: 12,
        fontFamily: FONT,
        controlHeight: 40,
    },
}

const ALL_ROLES = ['Developer', 'Owner', 'Admin', 'User']

const allowedRolesFor = (currentRole) => {
    const currentLevel = ROLE_LEVELS[currentRole] || 0
    return ALL_ROLES.filter((r) => ROLE_LEVELS[r] < currentLevel)
}

const statusBadge = ({ enabled }) => (
    <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            enabled ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-slate-100 text-slate-500'
        }`}
    >
        <span className="h-[7px] w-[7px] rounded-full bg-current" aria-hidden="true" />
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
    const { data: permMeta } = useQuery({
        queryKey: ['perm-menus'],
        queryFn: getMyPermissions,
        enabled: canSetPerms,
        staleTime: 10 * 60 * 1000,
    })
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
                total: data?.pagination?.total ?? data?.users?.length ?? 0,
                pageSize: data?.pagination?.limit ?? limit,
                current: data?.pagination?.page ?? page,
            })
        } catch (error) {
            toast.error(
                error?.response?.data?.message || error.message || 'ดึงรายการผู้ใช้ไม่สำเร็จ'
            )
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
            toast.error(
                error?.response?.data?.message || error.message || 'เปลี่ยนสถานะไม่สำเร็จ'
            )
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
                    toast.error(
                        error?.response?.data?.message || error.message || 'ลบผู้ใช้ไม่สำเร็จ'
                    )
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
                    ...(values.role === 'Admin' && Object.keys(permDraft).length
                        ? { permissions: permDraft }
                        : {}),
                })
                toast.success('สร้างผู้ใช้สำเร็จ')
            }

            setModal(false)
            fetchUsers(pagination.current, pagination.pageSize, searchValue)
        } catch (error) {
            toast.error(
                error?.response?.data?.message || error.message || 'บันทึกผู้ใช้ไม่สำเร็จ'
            )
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
                <div className="flex items-center gap-2.5">
                    <span
                        aria-hidden="true"
                        className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-[#EEF0FF] text-sm font-bold uppercase text-[#3730A3]"
                    >
                        {String(text || '?').slice(0, 1)}
                    </span>
                    <Text strong className="text-sm">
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
                        }}
                        className="!m-0 !rounded-full !px-2.5 !py-0.5 !font-semibold"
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
                    <Text type="secondary" className="text-[13px]">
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
                        <Tag className="!m-0 !rounded-full !border !border-[#E6E8F0] !bg-[#F7F8FC] !px-2.5 !py-0.5 !text-[#5B6478]">
                            บัญชีของฉัน
                        </Tag>
                    )
                }

                const isStaffRow =
                    String(record.role?.name || record.role || '').trim() === 'Admin'
                return (
                    <Space size={6} wrap={false}>
                        {canSetPerms && isStaffRow && (
                            <Tooltip title="กำหนดสิทธิ์ว่าเห็น/แก้ไขเมนูไหนได้บ้าง">
                                <Button
                                    size="middle"
                                    icon={<SafetyCertificateOutlined />}
                                    onClick={() => setPermUser(record)}
                                    aria-label={`สิทธิ์ของ ${record.username}`}
                                    className="!rounded-xl"
                                >
                                    สิทธิ์
                                </Button>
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
                                icon={<EditOutlined />}
                                onClick={() => handleEdit(record)}
                                disabled={!roleOptions.length}
                                aria-label={`แก้ไข ${record.username}`}
                                className="!rounded-xl !border-[#C7CCF5] !bg-[#EEF0FF] !font-semibold !text-[#3730A3] hover:!border-[#C7CCF5] hover:!bg-[#E0E4FF] hover:!text-[#3730A3]"
                            />
                        </Tooltip>

                        <Tooltip
                            title={
                                record.enabled ? 'หยุดใช้งานบัญชีนี้' : 'เปิดใช้งานบัญชีนี้'
                            }
                        >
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
                                className="!rounded-xl"
                            />
                        </Tooltip>

                        <Tooltip title="ลบผู้ใช้">
                            <Button
                                size="middle"
                                icon={<DeleteOutlined />}
                                onClick={() => handleDelete(record)}
                                aria-label={`ลบ ${record.username}`}
                                className="!rounded-xl !border-[#FECACA] !bg-[#FEF2F2] !font-semibold !text-[#DC2626] hover:!border-[#FCA5A5] hover:!bg-[#FEE2E2] hover:!text-[#B91C1C]"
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
            <div
                style={{ fontFamily: FONT }}
                className="min-h-screen w-full overflow-x-hidden bg-[#F4F5F9] px-3 pt-3 pb-24 text-[#0F172A] sm:px-6 sm:pt-6 sm:pb-14 lg:px-8 lg:pt-8"
            >
                <div className="flex w-full flex-col gap-3.5 sm:gap-5">
                    <PageHeader
                        title="จัดการผู้ใช้งาน"
                        subtitle="สร้าง แก้ไข และกำหนดสถานะบัญชีผู้ใช้ในระบบ"
                        icon={<UserOutlined />}
                        action={
                            <Button
                                type="primary"
                                icon={<PlusOutlined />}
                                onClick={handleCreate}
                                disabled={!roleOptions.length}
                                className="!h-10 !w-full !rounded-xl !border-none !bg-[#4F46E5] !px-5 !font-semibold !text-white !shadow-[0_4px_12px_rgba(79,70,229,0.25)] hover:!bg-[#4338CA] sm:!h-11 sm:!w-auto"
                            >
                                เพิ่มผู้ใช้
                            </Button>
                        }
                    />

                    {/* KPI Summary */}
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3">
                        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E6E8F0] bg-white px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-4">
                            <div className="min-w-0">
                                <div className="truncate text-xs font-medium text-[#5B6478] sm:text-[13px]">
                                    บัญชีผู้ใช้ทั้งหมด
                                </div>
                                <div className="mt-0.5 text-xl font-bold leading-tight text-[#0F172A] sm:text-[26px]">
                                    {stats.total}
                                </div>
                            </div>
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF0FF] text-base text-[#4F46E5] sm:h-11 sm:w-11 sm:text-xl">
                                <TeamOutlined />
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E6E8F0] bg-white px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-4">
                            <div className="min-w-0">
                                <div className="truncate text-xs font-medium text-[#5B6478] sm:text-[13px]">
                                    กำลังใช้งานอยู่
                                </div>
                                <div className="mt-0.5 text-xl font-bold leading-tight text-[#166534] sm:text-[26px]">
                                    {stats.active}
                                </div>
                            </div>
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-base text-[#166534] sm:h-11 sm:w-11 sm:text-xl">
                                <SafetyCertificateOutlined />
                            </div>
                        </div>

                        <div className="col-span-2 flex items-center justify-between gap-2 rounded-2xl border border-[#E6E8F0] bg-white px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-4 lg:col-span-1">
                            <div className="min-w-0">
                                <div className="truncate text-xs font-medium text-[#5B6478] sm:text-[13px]">
                                    ผู้เช่าในหน้านี้
                                </div>
                                <div className="mt-0.5 text-xl font-bold leading-tight text-[#0F172A] sm:text-[26px]">
                                    {stats.tenants}
                                </div>
                            </div>
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-base text-[#0284C7] sm:h-11 sm:w-11 sm:text-xl">
                                <UserOutlined />
                            </div>
                        </div>
                    </div>

                    {/* Main Section */}
                    <section className="rounded-2xl border border-[#E6E8F0] bg-white p-3.5 sm:rounded-[20px] sm:p-6">
                        <div className="mb-4 flex flex-col justify-between gap-2.5 rounded-2xl border border-[#E6E8F0] bg-[#F7F8FC] p-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 sm:rounded-[14px] sm:p-3">
                            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
                                <Input.Search
                                    placeholder="ค้นหาชื่อผู้ใช้..."
                                    aria-label="ค้นหาชื่อผู้ใช้"
                                    prefix={<SearchOutlined className="text-[#5B6478]" />}
                                    value={searchValue}
                                    onChange={(e) => setSearchValue(e.target.value)}
                                    onSearch={(val) => fetchUsers(1, pagination.pageSize, val)}
                                    allowClear
                                    className="!w-full sm:!max-w-[280px] sm:!flex-1 lg:!max-w-[320px]"
                                />

                                <Select
                                    value={roleFilter}
                                    onChange={setRoleFilter}
                                    aria-label="กรองตามบทบาท"
                                    className="!w-full sm:!w-44"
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
                                <Text className="text-[13px] text-[#92400E]">
                                    บทบาทปัจจุบันไม่สามารถสร้างหรือแก้ไขผู้ใช้บทบาทอื่นได้
                                </Text>
                            )}
                        </div>

                        <Table
                            rowKey="_id"
                            dataSource={displayedUsers}
                            columns={columns}
                            loading={loading}
                            pagination={{
                                ...pagination,
                                showSizeChanger: true,
                                showTotal: (total, range) => (
                                    <span className="text-xs text-[#5B6478]">
                                        {`${range[0]}-${range[1]} จาก ${total} รายการ`}
                                    </span>
                                ),
                                onChange: (page, nextPageSize) =>
                                    fetchUsers(page, nextPageSize, searchValue),
                            }}
                            scroll={{ x: 'max-content' }}
                        />
                    </section>
                </div>

                <UserPermissionsModal
                    user={permUser}
                    open={!!permUser}
                    onClose={() => setPermUser(null)}
                />

                <Modal
                    title={
                        <span className="text-base font-bold text-[#0F172A] sm:text-lg">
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
                    width="min(520px, calc(100vw - 24px))"
                    styles={{
                        content: {
                            borderRadius: 20,
                            padding: 'clamp(16px, 3vw, 24px)',
                        },
                    }}
                >
                    <Form
                        form={form}
                        layout="vertical"
                        onFinish={handleSubmit}
                        className="pt-2.5"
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
                                    rules={[
                                        {
                                            required: true,
                                            message: 'กรุณาเลือกว่าพนักงานคนนี้ทำอะไรได้บ้าง',
                                        },
                                    ]}
                                    extra={
                                        <Button
                                            type="link"
                                            size="small"
                                            disabled={!Object.keys(permDraft).length}
                                            onClick={() => setPermDetail((v) => !v)}
                                            className="!p-0"
                                        >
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
                                    <div className="mb-4 max-h-80 overflow-y-auto rounded-xl border border-[#E6E8F0] px-3 py-1">
                                        <PermissionEditor
                                            menus={permMenus}
                                            value={permDraft}
                                            onChange={setPermDraft}
                                        />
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
                            label={
                                editId ? 'รหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)' : 'รหัสผ่าน'
                            }
                            rules={[
                                { min: 6, message: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' },
                                ({ getFieldValue }) => ({
                                    validator: (_, value) => {
                                        if (!value && !editId) {
                                            return Promise.reject(
                                                new Error('กรุณากรอกรหัสผ่าน')
                                            )
                                        }
                                        if (
                                            value &&
                                            getFieldValue('confirmPassword') !== value
                                        ) {
                                            return Promise.reject(
                                                new Error('รหัสผ่านไม่ตรงกัน')
                                            )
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
                                            return Promise.reject(
                                                new Error('กรุณายืนยันรหัสผ่าน')
                                            )
                                        }
                                        if (value && value !== getFieldValue('password')) {
                                            return Promise.reject(
                                                new Error('รหัสผ่านไม่ตรงกัน')
                                            )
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