````mermaid
erDiagram

CUSTOMER ||--o{Booking :"has"
Staff || --o{Activity : "Created"
Activity || --o{Booking :"has"
Activity || --o{ TimeSoltQuota:"has"

CUSTOMER{
    int CustomerID pk
    string Username
    string Password
    string Email
    string Gender

}

Staff{
    int StaffID pk
    string Username
    string Password
    string Email
    string Gender
}

Activity{
    int ActivityID pk
    string Organizer
    string Name
    string Desc
    string BookingQuota
    string WalkinQuota
    string timeSlot
    string location    
    string UpdatedAt
    string status
    string Deadline
    string img
} 

Booking{
    int Booking pk
    int ActivityID fk
    int CustomerID fk
    string Status
}

TimeSoltQuota{
    int TimeSoltId pk
    int ActivityID fk
    int walkinQuota 
    int BookingQuota
}
