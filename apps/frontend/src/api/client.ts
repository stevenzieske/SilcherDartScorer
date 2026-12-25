import axios from "axios";
import { dropJudgePin, judgePin } from "./judgePin";

const http = axios.create({
    baseURL: '/api',
})

http.interceptors.request.use(config => {
    const raw = localStorage.getItem('auth')
    const admin = raw ? JSON.parse(raw)?.state?.pin : null
    // The judge screens use the judge's PIN, whatever else is stored on the device
    const pin = window.location.pathname.startsWith('/judge') ? judgePin() : admin
    if (pin) config.headers.set('Authorization', `Bearer ${pin}`)
    return config
})

http.interceptors.response.use(
    res => res,
    err => {
        if (err?.response?.status === 401 && window.location.pathname.startsWith('/judge')) dropJudgePin()
        if (err?.response?.status === 401 && window.location.pathname.startsWith('/admin')) {
            localStorage.removeItem('auth')
            window.location.href = '/admin/login'
        }
        return Promise.reject(err)
    }
)

export default http
