const supportContacts = [
  {
    name: "Revanth",
    email: "revanth15071@gmail.com",
    phone: "+91 9110320986",
  },
  {
    name: "Harsha",
    email: "theoneharsha@gmail.com",
    phone: "+91 7842179439",
  },
];

function Support() {
  return (
    <section className="panel">
      <div className="panel-head">
        <h1>Contact Support</h1>
        <p>Reach out for platform setup, troubleshooting, deployment, and account issues.</p>
      </div>

      <div className="support-grid">
        {supportContacts.map((contact) => (
          <article className="support-card" key={contact.email}>
            <h3>{contact.name}</h3>
            <p>
              Email:
              {" "}
              <a href={`mailto:${contact.email}`}>{contact.email}</a>
            </p>
            <p>
              Mobile:
              {" "}
              <a href={`tel:${contact.phone.replace(/\s+/g, "")}`}>{contact.phone}</a>
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

export default Support;
