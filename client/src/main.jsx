import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import './service/api' // ตั้งค่า axios interceptor (แนบ token ทุก request)
import './utilities/unifyNotifications' // แจ้งเตือนทุกแบบ (antd message / SweetAlert แจ้งผล) ใช้การ์ดเดียวกัน
import { registerServiceWorker } from './pwa'

registerServiceWorker() // PWA: ทำงานเฉพาะตอน build จริง

import {Provider} from 'react-redux'
import { configureStore } from "@reduxjs/toolkit";
import rootReducer from "./service/reducers/index";
import { composeWithDevTools } from "@redux-devtools/extension";
import { HelmetProvider } from "react-helmet-async";

const store = configureStore({reducer: rootReducer},composeWithDevTools)
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import { BrowserRouter as Router } from "react-router-dom";
//useParams
import { QueryParamProvider } from 'use-query-params';
import { ReactRouter6Adapter } from 'use-query-params/adapters/react-router-6';
import { ToastContainer } from 'react-toastify';
import { StoreContextProvider } from './pages/admin/StepperForm/StoreContextProvider .jsx'
import { initTheme } from './theme/themeEngine'


// ธีมสีที่เลือกไว้ในเครื่องนี้ (ค่าเริ่มต้น = แบบเดิม ไม่ทำอะไร)
initTheme();

// ✅ ไม่ต้องใช้ useState
const queryClient = new QueryClient();
const root = ReactDOM.createRoot(document.getElementById("root"));

root.render(
  <Provider store={store}>
    <HelmetProvider>
      <Router>
       <QueryClientProvider client={queryClient}>

         <QueryParamProvider adapter={ReactRouter6Adapter}>
    
    <StoreContextProvider>
           <App />
    </StoreContextProvider>
        
      </QueryParamProvider>
       </QueryClientProvider>
         
      </Router>
    </HelmetProvider>
  </Provider>
);


// import React from 'react'
// import ReactDOM from 'react-dom/client'
// import App from './App.jsx'
// import './index.css'

// // import {Provider} from 'react-redux'

// // import { configureStore } from "@reduxjs/toolkit";

// // import rootReducer from "../service/reducers/index";

// // import { composeWithDevTools } from "redux-devtools-extension";

// const store = configureStore({reducer: rootReducer})

// ReactDOM.createRoot(document.getElementById('root')).render(
//   // <Provider store={store}>
//     <App />
//   // </Provider>
  
// )
