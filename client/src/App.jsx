import { ToastContainer } from 'react-toastify'
import './App.css'
import AppRoutes from './routes/AppRoutes'

import "react-toastify/dist/ReactToastify.css"
import { FileUploadProvider } from './service/context/FileUploadContext'
import { MobileProvider } from './contexts/MobileContext'
import { ConfigProvider } from 'antd'
import GlobalStyles from './components/common/GlobalStyles'
import thTH from 'antd/locale/th_TH'
import dayjs from 'dayjs'
import 'dayjs/locale/th'

dayjs.locale('th')

// ธีมพื้นฐานทั้งแอป (STYLE_GUIDE.md) — หน้าที่มี ConfigProvider ของตัวเองจะทับค่าเหล่านี้ได้
const APP_THEME = {
  token: {
    colorPrimary: '#4F46E5',
    colorLink: '#4F46E5',
    borderRadius: 12,
    fontFamily: "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif",
    colorText: '#0F172A',
    colorTextSecondary: '#5B6478',
    colorBorderSecondary: '#E6E8F0',
    colorBgLayout: '#F4F5F9',
  },
}


function App() {

  return (
    <ConfigProvider locale={thTH} theme={APP_THEME}>
    <GlobalStyles />
    <div>
      <MobileProvider>
        <FileUploadProvider>
          <ToastContainer
            position="top-right"
            autoClose={3500}
            hideProgressBar={false}
            newestOnTop
            closeOnClick
            rtl={false}
            pauseOnFocusLoss
            draggable
            pauseOnHover
            theme="light"
            limit={4}
          />

          <AppRoutes />
        </FileUploadProvider>
      </MobileProvider>
    </div>
    </ConfigProvider>
  )
}

export default App
