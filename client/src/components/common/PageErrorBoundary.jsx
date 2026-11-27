import { Button, Result } from 'antd';
import React from 'react';

/**
 * กันไม่ให้หน้าใดหน้าหนึ่งพังแล้วทั้งแอปเป็นหน้าขาว
 * ใช้ครอบ <Outlet/> ใน AppContent และใส่ key={pathname} เพื่อรีเซ็ตเมื่อเปลี่ยนหน้า
 */
class PageErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
        return { error };
    }

    componentDidCatch(error, info) {
        console.error('Page crashed:', error, info?.componentStack);
    }

    render() {
        if (this.state.error) {
            return (
                <Result
                    status="error"
                    title="หน้านี้เกิดข้อผิดพลาด"
                    subTitle={String(this.state.error?.message || this.state.error)}
                    extra={
                        <Button type="primary" onClick={() => this.setState({ error: null })}>
                            ลองใหม่
                        </Button>
                    }
                />
            );
        }
        return this.props.children;
    }
}

export default PageErrorBoundary;
