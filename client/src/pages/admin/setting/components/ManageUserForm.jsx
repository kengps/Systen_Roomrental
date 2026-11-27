import React, { useState, useEffect } from 'react'
import {
    Table,
    Modal,
    Form,
    Input,
    Select,
    Switch,
    Button,
    Space,
    Badge,
    Typography,
    Pagination,
    ConfigProvider,
} from 'antd'
import { UserOutlined, EditOutlined, DeleteOutlined, CheckCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { toast } from 'react-toastify'
import PageHeader from '../../../../components/common/PageHeader'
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

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif"
const theme = { token: { colorPrimary: '#4F46E5', borderRadius: 12, fontFamily: FONT, controlHeight: 44 } }
const sectionStyle = { background: '#FFFFFF', border: '1px solid #E6E8F0', borderRadius: 20, padding: 24 }
const ALL_ROLES = ['Developer', 'Owner', 'Admin', 'User']

const allowedRolesFor = (currentRole) => {
    const currentLevel = ROLE_LEVELS[currentRole] || 0
    return ALL_ROLES.filter((r) => ROLE_LEVELS[r] < currentLevel)
}

const statusBadge = ({ enabled }) => (
    <Badge
        status={enabled ? 'success' : 'default'}
        text={enabled ? 'ใช้งาน' : 'หยุดใช้งาน'}
    />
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
    const [editId, setEditId] = useState(null)
    const [form] = Form.useForm()
    const [saving, setSaving] = useState(false)

    const fetchUsers = async (page = pagination.current, limit = pagination.pageSize) => {
        setLoading(true)
        try {
            const res = await listUsers({ page, limit, search: searchValue, apartmentId: currentApartmentId })
            const data = res?.result ?? res
            setUsers(data?.users ?? [])
            setPagination((prev) => ({
                ...prev,
                total: data?.pagination?.total ?? 0,
                pageSize: data?.pagination?.limit ?? prev.pageSize,
                current: data?.pagination?.page ?? prev.current,
            }))
        } catch (error) {
            toast.error(error?.response?.data?.message || error.message || 'ดึงรายการผู้ใช้ไม่สำเร็จ')
        } finally {
            setLoading(false)
        }
    }

    const [searchValue, setSearchValue] = useState('')

    useEffect(() => {
        fetchUsers()
    }, [])

    const handleCreate = () => {
        setEditId(null)
        form.resetFields()
        form.setFieldsValue({ role: roleOptions[0] || '', enabled: true, password: '', confirmPassword: '' })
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
            fetchUsers()
        } catch (error) {
            toast.error(error?.response?.data?.message || error.message || 'เปลี่ยนสถานะไม่สำเร็จ')
        }
    }

    const handleDelete = async (record) => {
        if (String(record._id) === String(currentUserId)) return
        confirm({
            title: `ลบผู้ใช้ ${record.username} ใช่หรือไม่?`,
            content: 'ข้อมูลผู้ใช้จะถูกลบถาวรและกู้คืนไม่ได้',
            okText: 'ลบ',
            cancelText: 'ยกเลิก',
            async onOk() {
                try {
                    await apiDeleteUser(record._id)
                    toast.success('ลบผู้ใช้สำเร็จ')
                    fetchUsers()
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
                ...(isEdit && values.role !== (target?.role?.name || target?.role) ? { role: values.role } : {}),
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
                    enabled: true,
                    apartmentId: currentApartmentId || undefined,
                })
                toast.success('สร้างผู้ใช้สำเร็จ')
            }

            setModal(false)
            fetchUsers()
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
            width: 220,
            render: (text, record) => (
                <Text strong>{text}</Text>
            ),
        },
        {
            title: 'บทบาท',
            dataIndex: 'role',
            key: 'role',
            width: 140,
            render: (role) => roleTh(role?.name || role) || '-',
        },
        {
            title: 'อพาร์ทเมนท์',
            dataIndex: 'apartmentId',
            key: 'apartment',
            width: 160,
            render: (apartment) => {
                if (!apartment) return '-'
                return typeof apartment === 'object' ? (apartment.apartmentName || '-') : String(apartment)
            },
        },
        {
            title: 'สถานะ',
            key: 'status',
            width: 120,
            render: (_, record) => statusBadge(record),
        },
        {
            title: 'สร้างเมื่อ',
            dataIndex: 'createdAt',
            key: 'createdAt',
            width: 160,
            render: (text) => text ? new Date(text).toLocaleString('th-TH') : '-',
        },
        {
            title: 'จัดการ',
            key: 'action',
            width: 220,
            fixed: 'right',
            render: (_, record) => {
                const isSelf = String(record._id) === String(currentUserId)
                return (
                    <Space size="small">
                        {!isSelf && (
                            <Button
                                icon={<EditOutlined />}
                                onClick={() => handleEdit(record)}
                                disabled={!roleOptions.length}
                                title={roleOptions.length ? 'แก้ไขผู้ใช้' : 'ไม่มีบทบาทที่สร้างได้'}
                            />
                        )}
                        {!isSelf && (
                            <Button
                                icon={
                                    record.enabled ? <CheckCircleOutlined /> : <DeleteOutlined />
                                }
                                onClick={() => handleToggle(record)}
                                type={record.enabled ? 'default' : 'primary'}
                                title={record.enabled ? 'หยุดใช้งาน' : 'เปิดใช้งาน'}
                            />
                        )}
                        {!isSelf && (
                            <Button
                                icon={<DeleteOutlined />}
                                danger
                                onClick={() => handleDelete(record)}
                            >
                                ลบ
                            </Button>
                        )}
                        {isSelf && <Button disabled>ตัวเอง</Button>}
                    </Space>
                )
            },
        },
    ]

    return (
        <ConfigProvider theme={theme}>
        <div style={{ fontFamily: FONT }}>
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
                        style={{ fontWeight: 600 }}
                    >
                        เพิ่มผู้ใช้
                    </Button>
                }
            />

            <section style={sectionStyle}>
            <div style={{ marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <Input.Search
                    placeholder="ค้นหาชื่อผู้ใช้"
                    aria-label="ค้นหาชื่อผู้ใช้"
                    value={searchValue}
                    onChange={(e) => setSearchValue(e.target.value)}
                    onSearch={() => fetchUsers()}
                    allowClear
                    style={{ maxWidth: 360 }}
                />
                {roleOptions.length === 0 && (
                    <Text style={{ color: '#92400E' }}>
                        บทบาทปัจจุบันไม่สามารถสร้างผู้ใช้บทบาทอื่นได้
                    </Text>
                )}
            </div>

            <Table
                rowKey="_id"
                dataSource={users}
                columns={columns}
                loading={loading}
                pagination={{
                    ...pagination,
                    showSizeChanger: true,
                    onChange: (page, pageSize) => fetchUsers(page, pageSize),
                }}
                scroll={{ x: 'max-content' }}
            />
            </section>

            <Modal
                title={editId ? 'แก้ไขผู้ใช้' : 'เพิ่มผู้ใช้'}
                open={modal}
                onOk={() => form.submit()}
                onCancel={() => setModal(false)}
                confirmLoading={saving}
                width={520}
            >
                <Form form={form} layout="vertical" onFinish={handleSubmit}>
                    <Form.Item
                        name="username"
                        label="ชื่อผู้ใช้"
                        rules={[{ required: true, message: 'กรุณากรอกชื่อผู้ใช้' }, { min: 3, message: 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร' }]}
                    >
                        <Input disabled={!!editId} />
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
                                    <Option key={r} value={r}>{roleTh(r)}</Option>
                                ))}
                            </Select>
                        </Form.Item>
                    )}

                    <Form.Item name="enabled" label="สถานะ" valuePropName="checked" initialValue={true}>
                        <Switch />
                    </Form.Item>

                    <Form.Item
                        name="password"
                        label={editId ? 'รหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)' : 'รหัสผ่าน'}
                        rules={[
                            { min: 6, message: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' },
                            ({ getFieldValue }) => ({
                                validator: (_, value) => {
                                    if (!value && !editId) return Promise.reject(new Error('กรุณากรอกรหัสผ่าน'))
                                    if (value && getFieldValue('confirmPassword') !== value) {
                                        return Promise.reject(new Error('รหัสผ่านไม่ตรงกัน'))
                                    }
                                    return Promise.resolve()
                                },
                            }),
                        ]}
                    >
                        <Input.Password />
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
                        <Input.Password />
                    </Form.Item>
                </Form>
            </Modal>
        </div>
        </ConfigProvider>
    )
}

export default ManageUserForm
