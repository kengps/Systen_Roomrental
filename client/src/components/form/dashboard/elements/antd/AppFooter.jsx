import React from "react";
import { Box, Typography } from "@mui/material";
import { Layout } from "antd";

const { Footer } = Layout
function AppFooter() {
    return (
        <Footer
            style={{
                textAlign: 'center',
                color: '#5B6478',
                fontSize: 13,
                fontFamily: "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif",
                background: 'transparent',
            }}
        >
            ระบบห้องเช่า ©{new Date().getFullYear()}
        </Footer>
    );
}

export default AppFooter;
