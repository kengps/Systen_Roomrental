import { PlusOutlined } from '@ant-design/icons';
import { Upload, message } from 'antd';
import { uploadImage } from '../../service/api/repairs.js';

const MAX_MB = 10;

/** อัปโหลดรูป (สูงสุด max รูป) → value/onChange เป็น [{ key, url }] */
export default function RepairImageUpload({ value = [], onChange, max = 3 }) {
    const fileList = value.map((img, i) => ({ uid: img.key || String(i), name: `รูป ${i + 1}`, status: 'done', url: img.url, key: img.key }));

    return (
        <Upload
            accept="image/jpeg,image/png,image/webp"
            listType="picture-card"
            fileList={fileList}
            beforeUpload={(file) => {
                if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { message.error('รองรับเฉพาะไฟล์รูป jpg, png, webp'); return Upload.LIST_IGNORE; }
                if (file.size > MAX_MB * 1024 * 1024) { message.error(`รูปใหญ่เกิน ${MAX_MB} MB`); return Upload.LIST_IGNORE; }
                return true;
            }}
            customRequest={async ({ file, onSuccess, onError }) => {
                try {
                    const img = await uploadImage(file);
                    onChange?.([...value, img].slice(0, max));
                    onSuccess?.(img);
                } catch (e) {
                    message.error(e.message || 'อัปโหลดรูปไม่สำเร็จ');
                    onError?.(e);
                }
            }}
            onRemove={(f) => { onChange?.(value.filter((x) => x.key !== f.key)); return true; }}
            showUploadList={{ showPreviewIcon: false }}
        >
            {value.length >= max ? null : (
                <div>
                    <PlusOutlined />
                    <div style={{ marginTop: 6, fontSize: 13 }}>เพิ่มรูป</div>
                </div>
            )}
        </Upload>
    );
}
